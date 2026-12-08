const nodemailer = require("nodemailer");

class EmailServiceError extends Error {
  constructor(message, { statusCode = 500, code = "EMAIL_ERROR" } = {}) {
    super(message);
    this.name = "EmailServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

const getSmtpConfig = () => {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    String(process.env.SMTP_SECURE || "").toLowerCase() === "true" ||
    port === 465;

  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  const from = (process.env.SMTP_FROM || "").trim();

  const authRequired =
    String(process.env.SMTP_AUTH || "true").toLowerCase() !== "false";

  return {
    host,
    port,
    secure,
    user,
    pass,
    from,
    authRequired,
  };
};

const isEmailConfigured = () => {
  const config = getSmtpConfig();

  return Boolean(
    config.host &&
      config.from &&
      (!config.authRequired || (config.user && config.pass))
  );
};

const createTransporter = () => {
  const config = getSmtpConfig();

  if (!isEmailConfigured()) {
    throw new EmailServiceError(
      "Email service is not configured correctly.",
      {
        statusCode: 503,
        code: "EMAIL_NOT_CONFIGURED",
      }
    );
  }

  const transporterOptions = {
    host: config.host,
    port: config.port,
    secure: config.secure,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  };

  if (config.authRequired) {
    transporterOptions.auth = {
      user: config.user,
      pass: config.pass,
    };
  }

  return nodemailer.createTransport(transporterOptions);
};

const sendRegistrationOtpEmail = async ({
  to,
  fullName,
  otp,
  expiryMinutes = 5,
}) => {
  if (!to || !otp) {
    throw new EmailServiceError(
      "Recipient email and OTP are required.",
      {
        statusCode: 400,
        code: "INVALID_EMAIL_DETAILS",
      }
    );
  }

  const config = getSmtpConfig();
  const transporter = createTransporter();

  const safeName = String(fullName || "Patient")
    .replace(/[<>&"']/g, "");

  const mailOptions = {
    from: config.from,
    to,
    subject: "CareSync - Email Verification OTP",

    text: `
Hello ${safeName},

Thank you for registering with CareSync.

Your email verification OTP is: ${otp}

This OTP is valid for ${expiryMinutes} minutes.

Please do not share this OTP with anyone.

If you did not request this verification, please ignore this email.

Regards,
CareSync Healthcare Team
    `,

    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CareSync Email Verification</title>
</head>

<body style="
  margin: 0;
  padding: 0;
  background-color: #f4f7fb;
  font-family: Arial, sans-serif;
">

  <div style="
    max-width: 520px;
    margin: 35px auto;
    background-color: #ffffff;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 4px 18px rgba(0,0,0,0.08);
  ">

    <div style="
      background-color: #087f8c;
      padding: 25px;
      text-align: center;
      color: #ffffff;
    ">
      <h1 style="margin: 0; font-size: 26px;">
        CareSync
      </h1>

      <p style="margin: 8px 0 0; font-size: 14px;">
        Healthcare Management Platform
      </p>
    </div>

    <div style="padding: 30px; color: #333333;">

      <h2 style="color: #087f8c;">
        Email Verification
      </h2>

      <p>Hello ${safeName},</p>

      <p>
        Thank you for registering with CareSync.
        Please use the OTP below to verify your email address.
      </p>

      <div style="
        margin: 25px 0;
        padding: 18px;
        background-color: #eef8f9;
        border-radius: 8px;
        text-align: center;
      ">

        <p style="
          margin: 0 0 10px;
          color: #555555;
          font-size: 14px;
        ">
          Your verification code
        </p>

        <h1 style="
          margin: 0;
          color: #087f8c;
          letter-spacing: 8px;
          font-size: 32px;
        ">
          ${otp}
        </h1>

      </div>

      <p>
        This OTP is valid for
        <strong>${expiryMinutes} minutes</strong>.
      </p>

      <p style="
        color: #d9534f;
        font-size: 13px;
      ">
        Do not share this OTP with anyone.
      </p>

      <p style="font-size: 14px;">
        If you did not request this verification,
        please ignore this email.
      </p>

      <p style="margin-top: 30px;">
        Regards,<br>
        <strong>CareSync Healthcare Team</strong>
      </p>

    </div>

    <div style="
      background-color: #f4f7fb;
      padding: 15px;
      text-align: center;
      color: #777777;
      font-size: 12px;
    ">
      This is an automated email. Please do not reply.
    </div>

  </div>

</body>
</html>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);

    console.log("Registration OTP email sent successfully:", {
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    });

    return info;
  } catch (error) {
    console.error("Brevo SMTP delivery error:", {
      message: error.message,
      code: error.code,
      responseCode: error.responseCode,
      command: error.command,
      response: error.response,
    });

    if (error instanceof EmailServiceError) {
      throw error;
    }

    throw new EmailServiceError(
      "Unable to send verification email right now. Please try again shortly.",
      {
        statusCode: 502,
        code: "EMAIL_DELIVERY_FAILED",
      }
    );
  }
};

module.exports = {
  EmailServiceError,
  isEmailConfigured,
  sendRegistrationOtpEmail,
};