const nodemailer = require("nodemailer");

const DEFAULT_BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

class EmailServiceError extends Error {
  constructor(message, { statusCode = 500, code = "EMAIL_ERROR" } = {}) {
    super(message);
    this.name = "EmailServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

const cleanEnvValue = (value) => {
  if (typeof value !== "string") return "";
  let trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const maskEmail = (email) => {
  const parts = String(email || "").split("@");
  if (parts.length !== 2) return "[invalid-email]";
  const local = parts[0];
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${parts[1]}`;
};

const parseSender = (rawFrom) => {
  const cleaned = cleanEnvValue(rawFrom);
  const angleMatch = cleaned.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    const name = cleanEnvValue(angleMatch[1]) || "CareSync Healthcare";
    const email = cleanEnvValue(angleMatch[2]);
    return { name, email, formatted: `${name} <${email}>` };
  }
  return {
    name: "CareSync Healthcare",
    email: cleaned,
    formatted: cleaned,
  };
};

const getEmailConfig = () => {
  const host = cleanEnvValue(process.env.SMTP_HOST);
  const rawPort = Number(cleanEnvValue(process.env.SMTP_PORT));
  const port =
    Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 587;
  const secure =
    cleanEnvValue(process.env.SMTP_SECURE).toLowerCase() === "true" || port === 465;

  const user = cleanEnvValue(process.env.SMTP_USER);
  const pass = cleanEnvValue(process.env.SMTP_PASS);
  const rawFrom = cleanEnvValue(process.env.SMTP_FROM || process.env.MAIL_FROM);
  const sender = parseSender(rawFrom);
  const brevoApiKey = cleanEnvValue(process.env.BREVO_API_KEY);
  const brevoApiUrl =
    cleanEnvValue(process.env.BREVO_API_URL) || DEFAULT_BREVO_API_URL;

  const authRequired =
    cleanEnvValue(process.env.SMTP_AUTH || "true").toLowerCase() !== "false";
  const rejectUnauthorized =
    cleanEnvValue(process.env.SMTP_TLS_REJECT_UNAUTHORIZED || "true").toLowerCase() !==
    "false";

  return {
    host,
    port,
    secure,
    user,
    pass,
    from: sender.formatted,
    sender,
    brevoApiKey,
    brevoApiUrl,
    authRequired,
    rejectUnauthorized,
  };
};

const isBrevoApiConfigured = (config = getEmailConfig()) =>
  Boolean(config.brevoApiKey && config.sender.email);

const isSmtpConfigured = (config = getEmailConfig()) =>
  Boolean(
    config.host &&
      config.sender.email &&
      (!config.authRequired || (config.user && config.pass))
  );

const isEmailConfigured = () => {
  const config = getEmailConfig();
  return isBrevoApiConfigured(config) || isSmtpConfigured(config);
};

const buildSmtpTransporter = (config, portOverride = config.port) => {
  const effectiveSecure =
    portOverride === config.port
      ? config.secure
      : cleanEnvValue(process.env.SMTP_SECURE).toLowerCase() === "true" ||
        portOverride === 465;

  const transporterOptions = {
    host: config.host,
    port: portOverride,
    secure: effectiveSecure,
    connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT_MS || 10000),
    greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS || 10000),
    socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 15000),
    tls: {
      rejectUnauthorized: config.rejectUnauthorized,
    },
  };

  if (config.authRequired) {
    transporterOptions.auth = {
      user: config.user,
      pass: config.pass,
    };
  }

  return nodemailer.createTransport(transporterOptions);
};

const buildOtpEmailContent = ({ fullName, otp, expiryMinutes = 5 }) => {
  const safeName = String(fullName || "Patient").replace(/[<>&"']/g, "");
  const subject = "CareSync - Email Verification OTP";

  const text = `
Hello ${safeName},

Thank you for registering with CareSync.

Your email verification OTP is: ${otp}

This OTP is valid for ${expiryMinutes} minutes.

Please do not share this OTP with anyone.

If you did not request this verification, please ignore this email.

Regards,
CareSync Healthcare Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CareSync Email Verification</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f7fb;font-family:Arial,sans-serif;">
  <div style="max-width:520px;margin:35px auto;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,0.08);">
    <div style="background-color:#087f8c;padding:25px;text-align:center;color:#ffffff;">
      <h1 style="margin:0;font-size:26px;">CareSync</h1>
      <p style="margin:8px 0 0;font-size:14px;">Healthcare Management Platform</p>
    </div>
    <div style="padding:30px;color:#333333;">
      <h2 style="color:#087f8c;">Email Verification</h2>
      <p>Hello ${safeName},</p>
      <p>Thank you for registering with CareSync. Please use the OTP below to verify your email address.</p>
      <div style="margin:25px 0;padding:18px;background-color:#eef8f9;border-radius:8px;text-align:center;">
        <p style="margin:0 0 10px;color:#555555;font-size:14px;">Your verification code</p>
        <h1 style="margin:0;color:#087f8c;letter-spacing:8px;font-size:32px;">${otp}</h1>
      </div>
      <p>This OTP is valid for <strong>${expiryMinutes} minutes</strong>.</p>
      <p style="color:#d9534f;font-size:13px;">Do not share this OTP with anyone.</p>
      <p style="font-size:14px;">If you did not request this verification, please ignore this email.</p>
      <p style="margin-top:30px;">Regards,<br><strong>CareSync Healthcare Team</strong></p>
    </div>
    <div style="background-color:#f4f7fb;padding:15px;text-align:center;color:#777777;font-size:12px;">
      This is an automated email. Please do not reply.
    </div>
  </div>
</body>
</html>
  `.trim();

  return { safeName, subject, text, html };
};

const sendViaBrevoHttpApi = async ({ config, to, safeName, subject, text, html }) => {
  console.info("Dispatching OTP email via Brevo HTTPS API:", {
    sender: maskEmail(config.sender.email),
    recipient: maskEmail(to),
  });

  let response;
  try {
    response = await fetch(config.brevoApiUrl || DEFAULT_BREVO_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "api-key": config.brevoApiKey,
      },
      body: JSON.stringify({
        sender: {
          name: config.sender.name,
          email: config.sender.email,
        },
        to: [{ email: to, name: safeName }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 15000)),
    });
  } catch (networkErr) {
    console.error("Brevo HTTPS API network error:", {
      message: networkErr?.message,
      name: networkErr?.name,
    });
    throw new EmailServiceError(
      "Unable to reach Brevo email API right now. Please try again shortly.",
      { statusCode: 502, code: "EMAIL_DELIVERY_FAILED" }
    );
  }

  const bodyText = await response.text().catch(() => "");
  let bodyJson = null;
  try {
    bodyJson = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    bodyJson = null;
  }

  if (!response.ok) {
    console.error("Brevo HTTPS API rejected request:", {
      status: response.status,
      code: bodyJson?.code || null,
      message: bodyJson?.message || bodyText.slice(0, 200),
    });
    throw new EmailServiceError(
      "Unable to send verification email right now. Please try again shortly.",
      { statusCode: 502, code: "EMAIL_DELIVERY_FAILED" }
    );
  }

  console.info("Registration OTP email sent via Brevo HTTPS API:", {
    messageId: bodyJson?.messageId || null,
    recipient: maskEmail(to),
  });
  return { messageId: bodyJson?.messageId || null, accepted: [to], rejected: [] };
};

const isNetworkTimeoutOrBlocked = (err) => {
  const code = String(err?.code || "").toUpperCase();
  const msg = String(err?.message || "");
  return (
    ["ETIMEDOUT", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ESOCKET"].includes(
      code
    ) || /timeout|greeting never received/i.test(msg)
  );
};

const sendViaSmtp = async ({ config, to, subject, text, html }) => {
  const mailOptions = {
    from: config.from,
    to,
    subject,
    text,
    html,
  };

  const portsToTry = [config.port];
  if (config.host.toLowerCase().includes("brevo.com") && config.port !== 2525) {
    portsToTry.push(2525);
  }

  let lastError = null;
  for (let i = 0; i < portsToTry.length; i += 1) {
    const attemptPort = portsToTry[i];
    const transporter = buildSmtpTransporter(config, attemptPort);

    console.info("Dispatching OTP email via SMTP:", {
      host: config.host,
      port: attemptPort,
      secure: attemptPort === 465 || (attemptPort === config.port && config.secure),
      authRequired: config.authRequired,
      sender: maskEmail(config.sender.email),
      recipient: maskEmail(to),
      attempt: i + 1,
    });

    try {
      const info = await transporter.sendMail(mailOptions);
      console.info("Registration OTP email sent via SMTP:", {
        messageId: info.messageId,
        port: attemptPort,
        acceptedCount: Array.isArray(info.accepted) ? info.accepted.length : 0,
        rejectedCount: Array.isArray(info.rejected) ? info.rejected.length : 0,
      });
      return info;
    } catch (error) {
      lastError = error;
      console.error("SMTP delivery error:", {
        host: config.host,
        port: attemptPort,
        message: error.message,
        code: error.code,
        responseCode: error.responseCode,
        command: error.command,
        response: error.response,
      });

      const canRetryNextPort =
        i < portsToTry.length - 1 && isNetworkTimeoutOrBlocked(error);
      if (canRetryNextPort) {
        console.warn(
          `SMTP port ${attemptPort} blocked/timed out (${error.code || error.message}); retrying fallback port ${portsToTry[i + 1]}...`
        );
        continue;
      }
      break;
    }
  }

  if (lastError && isNetworkTimeoutOrBlocked(lastError)) {
    console.error(
      "Diagnostic hint: Outbound SMTP ports (25/465/587) are blocked on Render Free Web Services. Configure BREVO_API_KEY (HTTPS port 443) or upgrade your Render instance."
    );
  }

  throw new EmailServiceError(
    "Unable to send verification email right now. Please try again shortly.",
    {
      statusCode: 502,
      code: "EMAIL_DELIVERY_FAILED",
    }
  );
};

const sendRegistrationOtpEmail = async ({
  to,
  fullName,
  otp,
  expiryMinutes = 5,
}) => {
  if (!to || !otp) {
    throw new EmailServiceError("Recipient email and OTP are required.", {
      statusCode: 400,
      code: "INVALID_EMAIL_DETAILS",
    });
  }

  const config = getEmailConfig();
  if (!isEmailConfigured()) {
    console.error("Email configuration incomplete:", {
      hasHost: Boolean(config.host),
      hasFrom: Boolean(config.sender.email),
      authRequired: config.authRequired,
      hasUser: Boolean(config.user),
      hasPass: Boolean(config.pass),
      hasBrevoApiKey: Boolean(config.brevoApiKey),
    });
    throw new EmailServiceError("Email service is not configured correctly.", {
      statusCode: 503,
      code: "EMAIL_NOT_CONFIGURED",
    });
  }

  const content = buildOtpEmailContent({ fullName, otp, expiryMinutes });

  // Prefer HTTPS port 443 API when BREVO_API_KEY is configured (works on Render Free Tier & locally)
  if (isBrevoApiConfigured(config)) {
    return sendViaBrevoHttpApi({ config, to, ...content });
  }

  return sendViaSmtp({ config, to, ...content });
};

module.exports = {
  EmailServiceError,
  isEmailConfigured,
  sendRegistrationOtpEmail,
};
