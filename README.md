# CareSync – Smart Healthcare Management Platform

CareSync is a full-stack Hospital Management System built with **React + Vite**, **Node.js + Express**, and **MongoDB Atlas**. It provides four role-scoped portals (**Patient**, **Doctor**, **Staff**, and **Admin**) along with AI-assisted clinical workflows powered by Google Gemini.

---

## Core Portals & Features

1. **Patient Portal**
   - Self-registration with **mandatory Email OTP Verification** (6-digit code, 5-minute expiry, resend cooldown, attempt limiting).
   - **Fixed 30-Minute Appointment Booking** (`Asia/Kolkata` IST schedule slots, live availability lookup, atomic double-booking & partial-overlap protection, reschedule & cancellation).
   - Medical records, active prescriptions, indoor hospital navigation, and emergency support.

2. **Doctor Portal**
   - Appointment management (`Waiting` / `Confirmed` / `Rejected` / `Completed`) and assigned patient charts.
   - **AI-Assisted SBAR Clinical Handover Summaries** powered by Google Gemini using de-identified MongoDB records:
     - **A. Patient Information** (Name, Patient ID, Age, Gender, Department, Assigned Doctor, Admission Date & Time, Ward & Bed)
     - **B. Situation** (Current condition, Primary diagnosis, Reason for admission, Clinical status)
     - **C. Background** (Medical history, Allergies, Previous surgeries, Current medications, Investigation reports)
     - **D. Assessment** (Latest vitals, Clinical observations, Test results, Condition changes, Pending investigations)
     - **E. Recommendation / Action Plan** (Treatment to continue, Pending tests/procedures, Follow-up, Monitoring instructions, Next shift tasks)
     - **F. Handover Details** (Handed over by, Received by, Date & Time, Review & approval status)
     - Missing records are marked `"Not recorded"` (no fabricated clinical facts), drafts remain fully editable before saving, and saved reports can be **shared directly between CareSync doctors**.

3. **Staff Portal**
   - Patient admission, bed assignment & transfers, clinical records/vitals logging, shift handover tasks (with Gemini AI draft assist), and attendance tracking.

4. **Admin Portal**
   - Hospital operations dashboard with **Gemini AI Operational Insights**, **Bed Occupancy Forecast**, **Consultation Wait-Time Estimation**, department/ward/bed management, staff task assignment, and doctor directory & **clinic availability management** (start/end hours & working days).

---

## Required Environment Variables (Local & Render)

Configure these variables in `backend/.env` locally or in your **Render Web Service -> Environment** settings:

### Core Database, Server & Auth
| Variable | Required | Description | Example / Notes |
| --- | --- | --- | --- |
| `PORT` | Optional | Express HTTP port | `5000` (Render sets automatically) |
| `NODE_ENV` | Recommended | Runtime mode (`production` on Render) | `production` |
| `MONGO_URI` | **Yes** | MongoDB Atlas connection string | `mongodb+srv://...` |
| `MONGO_DB_NAME` | **Yes** | Target MongoDB database name | `caresync` (prod) / `caresync_dev` (dev) |
| `SESSION_SECRET` | **Yes** | Express session signing secret | Long random string (32+ chars) |
| `CORS_ORIGIN` | **Yes** | Comma-separated allowed frontend origins | `https://your-frontend.onrender.com` |
| `ADMIN_EMAIL` | Optional | Fallback environment Admin login email | `admin@yourdomain.com` |
| `ADMIN_PASSWORD_HASH` | Optional | Bcrypt hash for fallback Admin account | `$2b$12$...` |

### Google Gemini AI
| Variable | Required | Description | Example / Notes |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | **Yes** (for AI) | Google Gemini API key | Kept strictly in backend env |
| `GEMINI_MODEL` | Optional | Gemini model ID | `gemini-flash-lite-latest` |
| `GEMINI_TIMEOUT_MS` | Optional | Upstream timeout in milliseconds | `25000` |

### Email OTP Verification (Brevo HTTPS API / Nodemailer SMTP)
| Variable | Required | Description | Example / Notes |
| --- | --- | --- | --- |
| `BREVO_API_KEY` | **Recommended on Render Free Tier** | Brevo v3 API key (`xkeysib-...`) over HTTPS port `443` | Never blocked by Render Free Tier outbound SMTP firewall |
| `SMTP_FROM` | **Yes** | Verified sender address (`Name <email>` or email) | `"CareSync Hospital <your-verified-sender@gmail.com>"` |
| `SMTP_HOST` | **Yes** (if not using `BREVO_API_KEY`) | SMTP server hostname | `smtp-relay.brevo.com` / `smtp.gmail.com` |
| `SMTP_PORT` | Optional (`587`) | SMTP port (`587` STARTTLS, `465` SSL, or `2525` Brevo fallback) | `587` (or `2525` for Brevo) |
| `SMTP_SECURE` | Optional | `true` for port `465`, `false` for `587`/`2525` | `false` |
| `SMTP_USER` | **Yes** (for SMTP auth) | SMTP username / login | Brevo SMTP login (`...@smtp-brevo.com`) |
| `SMTP_PASS` | **Yes** (for SMTP auth) | SMTP password or key | Brevo SMTP key (`xsmtpsib-...`) |
| `OTP_SECRET` | Optional | Dedicated HMAC secret for hashing OTPs | Falls back to `SESSION_SECRET` if omitted |
| `OTP_RESEND_COOLDOWN_SECONDS` | Optional | Seconds required between OTP resends | `30` |
| `OTP_RATE_LIMIT_MAX` | Optional | Max OTP requests per IP per 15 minutes | `30` |

> **Important for Render Free Tier:** Render Free Web Services block outbound traffic on standard SMTP ports (`25`, `465`, `587`), causing `ETIMEDOUT`. Set **`BREVO_API_KEY`** (from **Brevo → SMTP & API → API Keys**) alongside `SMTP_FROM` on Render so verification emails send reliably over HTTPS (`443`), while local development continues working via either `BREVO_API_KEY` or Nodemailer SMTP.

### Render Setup Tips (Email OTP)
1. **Using Gmail SMTP**: Enable 2-Step Verification on your Google account, generate an **App Password**, and set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=<your-gmail>`, `SMTP_PASS=<16-char-app-password>`, `SMTP_FROM="CareSync Hospital <<your-gmail>>"`.
2. **Using Brevo / SendGrid / Mailgun**: Create an SMTP key, set `SMTP_HOST` (e.g. `smtp-relay.brevo.com`), `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, and verified `SMTP_FROM`.
3. **Frontend Service**: Set `VITE_API_URL=https://<your-backend-service>.onrender.com` in the frontend static site environment on Render, and add your frontend URL to `CORS_ORIGIN` on the backend.
4. Ensure `NODE_ENV=production` on Render so secure cross-site session cookies (`SameSite=None; Secure`) function properly over HTTPS.

---

## Local Development

```bash
# Backend
cd backend
npm install
npm start

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```
