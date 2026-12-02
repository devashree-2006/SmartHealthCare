const dotenv = require("dotenv");
dotenv.config({ path: __dirname + "/.env" });

const express = require("express");
const cors = require("cors");
const session = require("express-session");
const MongoStore = require("connect-mongo").default;

const connectDB = require("./config/db");
const { getDbName } = require("./config/db");

const patientRoutes = require("./routes/patientRoutes");
const doctorRoutes = require("./routes/doctorRoutes");
const appointmentRoutes = require("./routes/appointmentRoutes");
const handoverRoutes = require("./routes/handoverRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const bedRoutes = require("./routes/bedRoutes");
const staffRoutes = require("./routes/staffRoutes");
const activityLogRoutes = require("./routes/activityLogRoutes");
const staffTaskRoutes = require("./routes/staffTaskRoutes");
const staffTransferRoutes = require("./routes/staffTransferRoutes");
const staffHandoverRoutes = require("./routes/staffHandoverRoutes");
const staffAttendanceRoutes = require("./routes/staffAttendanceRoutes");
const hospitalRoutes = require("./routes/hospitalRoutes");
const referralRoutes = require("./routes/referralRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const wardRoutes = require("./routes/wardRoutes");
const admissionRoutes = require("./routes/admissionRoutes");
const medicalRecordRoutes = require("./routes/medicalRecordRoutes");
const prescriptionRoutes = require("./routes/prescriptionRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const emergencyAlertRoutes = require("./routes/emergencyAlertRoutes");
const aiRoutes = require("./routes/aiRoutes");

const targetDbName = getDbName();
console.log("MongoDB URI loaded:", !!process.env.MONGO_URI);
console.log("Target Database:", targetDbName);

const app = express();

app.set("trust proxy", 1);

// Configurable CORS origins
const allowedOrigins = (
  process.env.CORS_ORIGIN ||
  process.env.CLIENT_ORIGIN ||
  "http://localhost:5173,http://localhost:5174"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
  })
);

app.use(express.json());

// Session configuration (isolated to targetDbName)
const sessionStore = MongoStore.create({
  mongoUrl: process.env.MONGO_URI,
  dbName: targetDbName,
  collectionName: "sessions",
  ttl: 24 * 60 * 60,
  mongoOptions: {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 20000,
  },
});

app.locals.sessionStore = sessionStore;
app.locals.closeSessionStore = async () => {
  if (typeof sessionStore?.close === "function") {
    await sessionStore.close();
  }
};

app.use(
  session({
    name: "caresync.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: sessionStore,
    cookie: {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  maxAge: 24 * 60 * 60 * 1000,
},
  })
);

// API Routes
app.use("/api/patients", patientRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/handovers", handoverRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/beds", bedRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/activity-logs", activityLogRoutes);
app.use("/api/staff-tasks", staffTaskRoutes);
app.use("/api/staff-transfers", staffTransferRoutes);
app.use("/api/staff-handovers", staffHandoverRoutes);
app.use("/api/staff-attendance", staffAttendanceRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/referrals", referralRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/wards", wardRoutes);
app.use("/api/admissions", admissionRoutes);
app.use("/api/medical-records", medicalRecordRoutes);
app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/emergency-alerts", emergencyAlertRoutes);
app.use("/api/ai", aiRoutes);

// Health / root route
app.get("/", (req, res) => {
  res.json({
    message: "CareSync Backend is running!",
    database: targetDbName,
  });
});

// Server startup
const startServer = async () => {
  try {
    if (!process.env.MONGO_URI || !process.env.SESSION_SECRET) {
      throw new Error("Missing MONGO_URI or SESSION_SECRET in .env");
    }

    await connectDB();

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`CareSync server running on port ${PORT} (db: ${targetDbName})`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

module.exports = app;
