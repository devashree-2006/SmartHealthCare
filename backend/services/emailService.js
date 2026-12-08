const nodemailer = require("nodemailer");

class EmailServiceError extends Error {
  constructor(message, { statusCode = 500, code = "EMAIL_SEND_FAILED" } = {}) {
    super(message);
    this.name = "EmailServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  const from = (
    process.env.SMTP_FROM ||
    process.env.MAIL_FROM ||
    user ||
    "CareSync Hospital <noreply@caresync.local>"
  ).trim();
  const requireAuth = String(process.env.SMTP_AUTH ?? "true").toLowerCase() !== "false";
  const rejectUnauthorized =
    String(process.env.SMTP_TLS_REJECT_UNAUTHORIZED ?? "true").toLowerCase() !== "false";

  return {
    host,
    port,
    secure,
    user,
    pass,
    from,
    requireAuth,
    rejectUnauthorized,
  };
}

function isEmailConfigured() {
  const cfg = getSmtpConfig();
  if (!cfg.host) return false;
  if (cfg.requireAuth && (!cfg.user || !cfg.pass)) return false;
  return true;
}

function createTransporter() {
  if (!isEmailConfigured()) {
    throw new EmailServiceError(
      "Email verification service is not configured. Please configure SMTP_HOST, SMTP_USER, and SMTP_PASS.",
      { statusCode: 503, code: "EMAIL_NOT_CONFIGURED" }
    );
  }

  const cfg = getSmtpConfig();
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    ...(cfg.requireAuth
      ? {
          auth: {
            user: cfg.user,
            pass: cfg.pass,
          },
        }
      : {}),
    tls: {
      rejectUnauthorized: cfg.rejectUnauthorized,
    },
    connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT_MS || 15000),
    greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT_MS || 15000),
    socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 20000),
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendRegistrationOtpEmail({ to, fullName, otp, expiryMinutes = 5 }) {
  const cfg = getSmtpConfig();
  const transporter = createTransporter();
  const safeName = escapeHtml(fullName || "Patient");
  const safeOtp = escapeHtml(otp);

  const subject = "CareSync Patient Portal – Verify Your Email Address";
  const text = [
    `Hello ${fullName || "Patient"},`,
    "",
    "Thank you for registering with CareSync Smart Healthcare Platform.",
    `Your One-Time Verification Code (OTP) is: ${otp}`,
    "",
    `This code expires in ${expiryMinutes} minutes. Do not share this code with anyone.`,
    "",
    "If you did not request a CareSync account, please ignore this message.",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px;">
      <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0284c7; margin: 0 0 8px;">CareSync Healthcare</p>
      <h2 style="margin: 0 0 12px; font-size: 20px;">Verify Your Email Address</h2>
      <p style="margin: 0 0 16px; line-height: 1.5; color: #334155;">Hello ${safeName},</p>
      <p style="margin: 0 0 16px; line-height: 1.5; color: #334155;">
        Enter the following 6-digit verification code to activate your CareSync Patient account:
      </p>
      <div style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 16px; text-align: center; margin: 18px 0;">
        <span style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #0369a1;">${safeOtp}</span>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #475569;">
        This code expires in <strong>${expiryMinutes} minutes</strong>. Never share your verification code with anyone.
      </p>
      <p style="margin: 0; font-size: 12px; color: #64748b;">
        If you did not create an account on CareSync, you can safely ignore this email.
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: cfg.from,
      to,
      subject,
      text,
      html,
    });
  } catch (error) {
    if (error instanceof EmailServiceError) throw error;
    throw new EmailServiceError(
      "Unable to send verification email right now. Please try again shortly.",
      { statusCode: 502, code: "EMAIL_DELIVERY_FAILED" }
    );
  }
}

module.exports = {
  EmailServiceError,
  isEmailConfigured,
  sendRegistrationOtpEmail,
};
