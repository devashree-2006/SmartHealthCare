const DEFAULT_GEMINI_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";
const DEFAULT_TIMEOUT_MS = 15000;

class GeminiServiceError extends Error {
  constructor(message, { statusCode = 502, code = "AI_UPSTREAM_ERROR" } = {}) {
    super(message);
    this.name = "GeminiServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

const sanitizeKey = (value) => (typeof value === "string" ? value.trim() : "");

const extractJsonPayload = (rawText) => {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new GeminiServiceError("Gemini returned an empty response.", {
      statusCode: 502,
      code: "AI_EMPTY_RESPONSE",
    });
  }

  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // Fall through to structured error
      }
    }
    throw new GeminiServiceError(
      "Gemini returned non-JSON content that could not be safely parsed.",
      { statusCode: 502, code: "AI_INVALID_FORMAT" }
    );
  }
};

/**
 * Invoke Google Gemini generateContent via server-side HTTPS fetch.
 * Never logs or echoes GEMINI_API_KEY in errors or responses.
 */
async function generateStructuredJson({
  systemInstruction,
  userPrompt,
  temperature = 0.2,
  maxOutputTokens = 1024,
}) {
  const apiKey = sanitizeKey(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    throw new GeminiServiceError(
      "Gemini AI service is not configured on the server (GEMINI_API_KEY missing).",
      { statusCode: 503, code: "AI_NOT_CONFIGURED" }
    );
  }

  const baseUrl = (
    process.env.GEMINI_API_BASE_URL || DEFAULT_GEMINI_BASE_URL
  ).replace(/\/+$/, "");
  let activeModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const timeoutMs = Math.max(
    1000,
    Number(process.env.GEMINI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS
  );

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: "application/json",
    },
  });

  let response;
  let responseText = "";
  const candidateModels =
    activeModel === "gemini-flash-lite-latest"
      ? [activeModel, activeModel, activeModel]
      : [activeModel, activeModel, "gemini-flash-lite-latest"];

  for (let attempt = 0; attempt < candidateModels.length; attempt++) {
    activeModel = candidateModels[attempt];
    const endpoint = `${baseUrl}/models/${encodeURIComponent(
      activeModel
    )}:generateContent`;

    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: requestBody,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (
        err?.name === "TimeoutError" ||
        err?.name === "AbortError" ||
        /timeout|aborted/i.test(err?.message || "")
      ) {
        throw new GeminiServiceError(
          "AI service request timed out. Please retry or continue manually.",
          { statusCode: 504, code: "AI_TIMEOUT" }
        );
      }
      throw new GeminiServiceError(
        "Unable to reach Gemini AI service. Please verify network connectivity or continue manually.",
        { statusCode: 502, code: "AI_NETWORK_ERROR" }
      );
    }

    responseText = await response.text();
    if (response.status === 503 && attempt < candidateModels.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }
    break;
  }

  let parsedBody = null;
  try {
    parsedBody = responseText ? JSON.parse(responseText) : null;
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    if (response.status === 400 && /api key/i.test(responseText)) {
      throw new GeminiServiceError(
        "Configured Gemini API key was rejected by the upstream service.",
        { statusCode: 502, code: "AI_AUTH_ERROR" }
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiServiceError(
        "Gemini API authentication failed. Please check the server GEMINI_API_KEY.",
        { statusCode: 502, code: "AI_AUTH_ERROR" }
      );
    }
    if (response.status === 429) {
      throw new GeminiServiceError(
        "Gemini API rate limit reached. Please try again shortly.",
        { statusCode: 503, code: "AI_RATE_LIMITED" }
      );
    }
    const safeUpstreamMsg =
      parsedBody?.error?.status || `HTTP ${response.status}`;
    throw new GeminiServiceError(
      `Gemini AI request failed (${safeUpstreamMsg}).`,
      { statusCode: 502, code: "AI_UPSTREAM_ERROR" }
    );
  }

  const candidateText =
    parsedBody?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("") || "";

  const structured = extractJsonPayload(candidateText);
  return {
    model: activeModel,
    data: structured,
  };
}

module.exports = {
  GeminiServiceError,
  generateStructuredJson,
  extractJsonPayload,
};
