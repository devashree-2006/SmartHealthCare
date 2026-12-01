const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { getDbName } = require("../config/db");
const Admin = require("../models/Admin");
const Hospital = require("../models/Hospital");
const HospitalBedAvailability = require("../models/HospitalBedAvailability");
const Department = require("../models/Department");
const Ward = require("../models/Ward");
const Doctor = require("../models/Doctor");
const Staff = require("../models/Staff");
const Patient = require("../models/Patient");
const Bed = require("../models/Bed");
const Admission = require("../models/Admission");
const Appointment = require("../models/Appointment");
const MedicalRecord = require("../models/MedicalRecord");
const Prescription = require("../models/Prescription");
const Notification = require("../models/Notification");
const Referral = require("../models/Referral");
const StaffTask = require("../models/StaffTask");

function dateOffsetDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

async function main() {
  const targetDb = getDbName();
  if (targetDb !== "caresync_dev") {
    throw new Error(
      `SAFETY ABORT: Target database must be "caresync_dev", got "${targetDb}". Refusing to seed.`
    );
  }

  const seedPassword = process.env.SEED_TEST_PASSWORD?.trim();
  if (!seedPassword || seedPassword.length < 8) {
    throw new Error(
      "SEED_TEST_PASSWORD must be configured in backend/.env with at least 8 characters."
    );
  }

  await mongoose.connect(process.env.MONGO_URI, {
    dbName: targetDb,
    serverSelectionTimeoutMS: 15000,
    socketTimeoutMS: 20000,
  });

  if (mongoose.connection.name !== "caresync_dev") {
    throw new Error(
      `SAFETY ABORT: Connected database mismatch ("${mongoose.connection.name}").`
    );
  }

  console.log(`Connected safely to "${mongoose.connection.name}". Starting idempotent seed...`);

  try {
    // 1. Primary Hospital (preserve existing CARESYNC-MAIN)
    let primaryHospital = await Hospital.findOne({ hospitalCode: "CARESYNC-MAIN" });
    if (!primaryHospital) {
      primaryHospital = await Hospital.create({
        hospitalCode: "CARESYNC-MAIN",
        name: "CareSync Main Hospital",
        normalizedName: "caresync main hospital",
        isInternal: true,
        address: "CareSync Medical Campus, Main Block",
        location: "Central Campus",
        coordinates: { lat: 12.9716, lng: 77.5946 },
        distanceKm: 0,
        contactNumber: "+91 80000 10000",
        contactEmail: "admissions@caresync.local",
        departments: [
          "General Medicine",
          "ICU",
          "Emergency",
          "Cardiology",
          "Private Care",
        ],
        isActive: true,
        apiIntegration: {
          enabled: true,
          providerType: "external_api",
          endpointUrl: "/api/beds",
          lastSyncedAt: new Date(),
        },
        createdBy: "System",
      });
    } else if (
      primaryHospital.coordinates?.lat === null ||
      primaryHospital.coordinates?.lat === undefined
    ) {
      primaryHospital.coordinates = { lat: 12.9716, lng: 77.5946 };
      primaryHospital.distanceKm = 0;
      await primaryHospital.save();
    }

    // 2. External Hospitals (3 fictional Indian hospitals)
    const externalHospitalDefs = [
      {
        hospitalCode: "EXT-SAHYADRI",
        name: "Sahyadri Multispeciality Hospital",
        address: "18th Main, HAL 2nd Stage, Indiranagar, Bengaluru",
        location: "Indiranagar",
        coordinates: { lat: 12.9784, lng: 77.6408 },
        distanceKm: 5.1,
        contactNumber: "+91 80400 11200",
        contactEmail: "referrals@sahyadri-demo.local",
        departments: ["Cardiology", "ICU", "Emergency", "Neurology", "General Medicine"],
        apiIntegration: { enabled: true, providerType: "partner_portal", endpointUrl: "", lastSyncedAt: new Date() },
        availabilities: [
          { category: "General Ward", totalBeds: 40, occupiedBeds: 28, verificationStatus: "Verified", dataSource: "Partner Portal", ageHours: 1 },
          { category: "ICU", totalBeds: 16, occupiedBeds: 11, verificationStatus: "Verified", dataSource: "Partner Portal", ageHours: 1 },
          { category: "Emergency", totalBeds: 12, occupiedBeds: 7, verificationStatus: "Verified", dataSource: "Partner Portal", ageHours: 1 },
          { category: "Private Room", totalBeds: 10, occupiedBeds: 6, verificationStatus: "Verified", dataSource: "Partner Portal", ageHours: 1 },
          { category: "Other", totalBeds: 4, occupiedBeds: 2, verificationStatus: "Verified", dataSource: "Partner Portal", ageHours: 1 },
        ],
      },
      {
        hospitalCode: "EXT-KAVERI",
        name: "Kaveri Heart & Trauma Institute",
        address: "42 11th Main Road, 4th Block, Jayanagar, Bengaluru",
        location: "Jayanagar",
        coordinates: { lat: 12.9299, lng: 77.5824 },
        distanceKm: 4.8,
        contactNumber: "+91 80400 22300",
        contactEmail: "desk@kaveri-demo.local",
        departments: ["Cardiology", "Orthopedics", "Emergency", "ICU", "General Medicine"],
        apiIntegration: { enabled: false, providerType: "manual", endpointUrl: "", lastSyncedAt: null },
        availabilities: [
          { category: "General Ward", totalBeds: 30, occupiedBeds: 24, verificationStatus: "Verified", dataSource: "Manual Staff Update", ageHours: 2 },
          { category: "ICU", totalBeds: 10, occupiedBeds: 10, verificationStatus: "Verified", dataSource: "Manual Admin Update", ageHours: 1 },
          { category: "Emergency", totalBeds: 8, occupiedBeds: 8, verificationStatus: "Verified", dataSource: "Manual Staff Update", ageHours: 1 },
          { category: "Private Room", totalBeds: 10, occupiedBeds: 6, verificationStatus: "Verified", dataSource: "Manual Admin Update", ageHours: 2 },
          { category: "Other", totalBeds: 4, occupiedBeds: 2, verificationStatus: "Verified", dataSource: "Manual Admin Update", ageHours: 2 },
        ],
      },
      {
        hospitalCode: "EXT-DECCAN",
        name: "Deccan Apex Care Center",
        address: "Plot 9, ITPL Main Road, Whitefield, Bengaluru",
        location: "Whitefield",
        coordinates: { lat: 12.9698, lng: 77.7499 },
        distanceKm: 16.8,
        contactNumber: "+91 80400 33400",
        contactEmail: "admissions@deccan-demo.local",
        departments: ["Neurology", "Pediatrics", "ICU", "General Medicine", "Dermatology"],
        apiIntegration: { enabled: false, providerType: "manual", endpointUrl: "", lastSyncedAt: null },
        availabilities: [
          { category: "General Ward", totalBeds: 25, occupiedBeds: 15, verificationStatus: "Stale", dataSource: "Manual Staff Update", ageHours: 18 },
          { category: "ICU", totalBeds: 12, occupiedBeds: 4, verificationStatus: "Pending Verification", dataSource: "Manual Admin Update", ageHours: 16 },
          { category: "Emergency", totalBeds: 10, occupiedBeds: 6, verificationStatus: "Stale", dataSource: "Manual Staff Update", ageHours: 18 },
          { category: "Private Room", totalBeds: 8, occupiedBeds: 8, verificationStatus: "Stale", dataSource: "Manual Admin Update", ageHours: 20 },
          { category: "Other", totalBeds: 5, occupiedBeds: 3, verificationStatus: "Stale", dataSource: "Manual Admin Update", ageHours: 18 },
        ],
      },
    ];

    const externalHospitals = [];
    for (const def of externalHospitalDefs) {
      let hosp = await Hospital.findOne({ hospitalCode: def.hospitalCode });
      if (!hosp) {
        hosp = await Hospital.create({
          hospitalCode: def.hospitalCode,
          name: def.name,
          isInternal: false,
          address: def.address,
          location: def.location,
          coordinates: def.coordinates,
          distanceKm: def.distanceKm,
          contactNumber: def.contactNumber,
          contactEmail: def.contactEmail,
          departments: def.departments,
          isActive: true,
          apiIntegration: def.apiIntegration,
          createdBy: "Seed Script",
        });
      }
      externalHospitals.push(hosp);

      for (const av of def.availabilities) {
        const existingAv = await HospitalBedAvailability.findOne({
          hospitalId: hosp._id,
          category: av.category,
        });
        if (!existingAv) {
          await HospitalBedAvailability.create({
            hospitalId: hosp._id,
            category: av.category,
            totalBeds: av.totalBeds,
            occupiedBeds: av.occupiedBeds,
            availableBeds: av.totalBeds - av.occupiedBeds,
            lastUpdatedAt: hoursAgo(av.ageHours),
            verificationStatus: av.verificationStatus,
            dataSource: av.dataSource,
            isReportedOnly: true,
            updatedBy: { id: "seed-script", name: "Seed Script", role: "admin" },
            notes: "Fictional hospital network availability for development testing.",
          });
        }
      }
    }

    // 3. Admins (2)
    const adminDefs = [
      { adminId: "ADM-001", name: "Vikramaditya Rao", email: "admin1@caresync.local", department: "Hospital Operations", phone: "9800001001" },
      { adminId: "ADM-002", name: "Nandini Kulkarni", email: "admin2@caresync.local", department: "Medical Administration", phone: "9800001002" },
    ];
    const admins = [];
    for (const def of adminDefs) {
      let admin = await Admin.findOne({ adminId: def.adminId });
      if (!admin) {
        admin = await Admin.create({
          ...def,
          passwordHash: await bcrypt.hash(seedPassword, 10),
          isActive: true,
        });
      }
      admins.push(admin);
    }

    // 4. Departments (8)
    const deptDefs = [
      { code: "CARD", name: "Cardiology", category: "Clinical", floor: "Second Floor", roomCode: "S-204", description: "Heart care consultations, ECG, and cardiac monitoring.", directions: ["Enter main lobby.", "Take lift to Second Floor.", "Turn left toward S-204."] },
      { code: "GENM", name: "General Medicine", category: "Clinical", floor: "First Floor", roomCode: "F-112", description: "Outpatient consultations and internal medicine checkups.", directions: ["Start at reception.", "Take stairs or lift to First Floor.", "Proceed to Room F-112."] },
      { code: "ORTH", name: "Orthopedics", category: "Clinical", floor: "Second Floor", roomCode: "S-215", description: "Bone, joint, and trauma rehabilitation services.", directions: ["Enter main lobby.", "Take lift to Second Floor.", "Follow Orthopedics signage to S-215."] },
      { code: "NEUR", name: "Neurology", category: "Clinical", floor: "Third Floor", roomCode: "T-308", description: "Neurological evaluation and stroke care clinic.", directions: ["Start at main reception.", "Take central lift to Third Floor.", "Proceed right to T-308."] },
      { code: "PEDS", name: "Pediatrics", category: "Clinical", floor: "First Floor", roomCode: "F-125", description: "Child and adolescent healthcare services.", directions: ["Enter main reception.", "Take East wing ramp or lift to First Floor.", "Locate Room F-125."] },
      { code: "EMER", name: "Emergency Medicine", category: "Emergency", floor: "Ground Floor", roomCode: "G-001", description: "24x7 trauma triage and urgent resuscitation.", directions: ["Enter Emergency Gate directly.", "Follow red floor markers to Triage G-001."] },
      { code: "CRIT", name: "Critical Care ICU", category: "Inpatient", floor: "Third Floor", roomCode: "T-301", description: "Intensive care monitoring and ventilator support.", directions: ["Use clinical elevator to Third Floor.", "Check in at ICU Nurses Station T-301."] },
      { code: "DERM", name: "Dermatology", category: "Clinical", floor: "First Floor", roomCode: "F-118", description: "Skin care and outpatient dermatology clinic.", directions: ["Start at main reception.", "Go to First Floor.", "Follow West corridor to F-118."] },
    ];
    const departments = [];
    for (const def of deptDefs) {
      let dept = await Department.findOne({ code: def.code });
      if (!dept) {
        dept = await Department.create({
          ...def,
          hospitalId: primaryHospital._id,
          accessible: true,
          isActive: true,
        });
      }
      departments.push(dept);
    }

    // 5. Doctors (12)
    const doctorDefs = [
      { doctorCode: "DOC-001", name: "Dr. Siddharth Deshmukh", email: "doc1@caresync.local", deptCode: "CARD", specialization: "Cardiology", qualification: "MBBS, MD, DM (Cardiology)", experience: 14, phone: "9800002001" },
      { doctorCode: "DOC-002", name: "Dr. Kavita Subramanian", email: "doc2@caresync.local", deptCode: "CARD", specialization: "Cardiology", qualification: "MBBS, DNB (Cardiology)", experience: 9, phone: "9800002002" },
      { doctorCode: "DOC-003", name: "Dr. Rajeshwar Iyer", email: "doc3@caresync.local", deptCode: "GENM", specialization: "General Medicine", qualification: "MBBS, MD (Internal Medicine)", experience: 12, phone: "9800002003" },
      { doctorCode: "DOC-004", name: "Dr. Sneha Hegde", email: "doc4@caresync.local", deptCode: "GENM", specialization: "General Medicine", qualification: "MBBS, MD", experience: 7, phone: "9800002004" },
      { doctorCode: "DOC-005", name: "Dr. Arvind Kulkarni", email: "doc5@caresync.local", deptCode: "ORTH", specialization: "Orthopedics", qualification: "MBBS, MS (Ortho)", experience: 11, phone: "9800002005" },
      { doctorCode: "DOC-006", name: "Dr. Pooja Menon", email: "doc6@caresync.local", deptCode: "ORTH", specialization: "Orthopedics", qualification: "MBBS, DNB (Ortho)", experience: 6, phone: "9800002006" },
      { doctorCode: "DOC-007", name: "Dr. Manish Chatterjee", email: "doc7@caresync.local", deptCode: "NEUR", specialization: "Neurology", qualification: "MBBS, MD, DM (Neurology)", experience: 15, phone: "9800002007" },
      { doctorCode: "DOC-008", name: "Dr. Deepika Bhatia", email: "doc8@caresync.local", deptCode: "PEDS", specialization: "Pediatrics", qualification: "MBBS, MD (Pediatrics)", experience: 8, phone: "9800002008" },
      { doctorCode: "DOC-009", name: "Dr.Harishankar Nair", email: "doc9@caresync.local", deptCode: "EMER", specialization: "Emergency Medicine", qualification: "MBBS, MD (Emergency Med)", experience: 10, phone: "9800002009" },
      { doctorCode: "DOC-010", name: "Dr. Anjali Verma", email: "doc10@caresync.local", deptCode: "EMER", specialization: "Emergency Medicine", qualification: "MBBS, MEM", experience: 5, phone: "9800002010" },
      { doctorCode: "DOC-011", name: "Dr. Pranav Joshi", email: "doc11@caresync.local", deptCode: "CRIT", specialization: "Critical Care", qualification: "MBBS, MD, IDCCM", experience: 13, phone: "9800002011" },
      { doctorCode: "DOC-012", name: "Dr. Shalini Kamath", email: "doc12@caresync.local", deptCode: "DERM", specialization: "Dermatology", qualification: "MBBS, MD (DVL)", experience: 9, phone: "9800002012" },
    ];
    doctorDefs[8].name = "Dr. Harishankar Nair";

    const deptByCode = new Map(departments.map((d) => [d.code, d]));
    const doctors = [];
    for (const def of doctorDefs) {
      let doc = await Doctor.findOne({ doctorCode: def.doctorCode });
      const dept = deptByCode.get(def.deptCode);
      if (!doc) {
        doc = await Doctor.create({
          doctorCode: def.doctorCode,
          name: def.name,
          email: def.email,
          password: await bcrypt.hash(seedPassword, 10),
          phone: def.phone,
          specialization: def.specialization,
          departmentId: dept._id,
          qualification: def.qualification,
          experience: def.experience,
          hospital: primaryHospital.name,
          hospitalId: primaryHospital._id,
          isActive: true,
        });
      }
      doctors.push(doc);
    }

    // Assign headDoctorId on the 8 departments idempotently
    const headMap = {
      CARD: doctors[0]._id,
      GENM: doctors[2]._id,
      ORTH: doctors[4]._id,
      NEUR: doctors[6]._id,
      PEDS: doctors[7]._id,
      EMER: doctors[8]._id,
      CRIT: doctors[10]._id,
      DERM: doctors[11]._id,
    };
    for (const dept of departments) {
      if (!dept.headDoctorId && headMap[dept.code]) {
        dept.headDoctorId = headMap[dept.code];
        await dept.save();
      }
    }

    // 6. Staff (15 across Nurse, Technician, Receptionist)
    const staffDefs = [
      { staffId: "STF-101", name: "Meenakshi Patil", role: "Nurse", deptCode: "CRIT", shift: "Morning", status: "On Duty", email: "stf101@caresync.local", phone: "9800003001" },
      { staffId: "STF-102", name: "Suresh Gowda", role: "Nurse", deptCode: "CRIT", shift: "Evening", status: "On Duty", email: "stf102@caresync.local", phone: "9800003002" },
      { staffId: "STF-103", name: "Lakshmi Narayanan", role: "Nurse", deptCode: "EMER", shift: "Night", status: "Off Duty", email: "stf103@caresync.local", phone: "9800003003" },
      { staffId: "STF-104", name: "Bhavana Shetty", role: "Nurse", deptCode: "GENM", shift: "Morning", status: "On Duty", email: "stf104@caresync.local", phone: "9800003004" },
      { staffId: "STF-105", name: "Rameshwar Kulkarni", role: "Nurse", deptCode: "CARD", shift: "Evening", status: "On Duty", email: "stf105@caresync.local", phone: "9800003005" },
      { staffId: "STF-106", name: "Pallavi Deshpande", role: "Nurse", deptCode: "PEDS", shift: "Morning", status: "Off Duty", email: "stf106@caresync.local", phone: "9800003006" },
      { staffId: "STF-107", name: "Aruna Reddy", role: "Nurse", deptCode: "ORTH", shift: "Night", status: "On Duty", email: "stf107@caresync.local", phone: "9800003007" },
      { staffId: "STF-108", name: "Karthik Hegde", role: "Technician", deptCode: "CRIT", shift: "Morning", status: "On Duty", email: "stf108@caresync.local", phone: "9800003008" },
      { staffId: "STF-109", name: "Nikhil Joshi", role: "Technician", deptCode: "CARD", shift: "Evening", status: "On Duty", email: "stf109@caresync.local", phone: "9800003009" },
      { staffId: "STF-110", name: "Swati Mishra", role: "Technician", deptCode: "NEUR", shift: "Night", status: "Off Duty", email: "stf110@caresync.local", phone: "9800003010" },
      { staffId: "STF-111", name: "Gaurav Tiwari", role: "Technician", deptCode: "EMER", shift: "Morning", status: "On Duty", email: "stf111@caresync.local", phone: "9800003011" },
      { staffId: "STF-112", name: "Divya Prabhu", role: "Receptionist", deptCode: "GENM", shift: "Morning", status: "On Duty", email: "stf112@caresync.local", phone: "9800003012" },
      { staffId: "STF-113", name: "Rohan Malhotra", role: "Receptionist", deptCode: "EMER", shift: "Evening", status: "On Duty", email: "stf113@caresync.local", phone: "9800003013" },
      { staffId: "STF-114", name: "Sunita Chauhan", role: "Receptionist", deptCode: "DERM", shift: "Morning", status: "Off Duty", email: "stf114@caresync.local", phone: "9800003014" },
      { staffId: "STF-115", name: "Kiran Pawar", role: "Receptionist", deptCode: "ORTH", shift: "Night", status: "Off Duty", email: "stf115@caresync.local", phone: "9800003015" },
    ];
    const staffList = [];
    for (const def of staffDefs) {
      let member = await Staff.findOne({ staffId: def.staffId });
      const dept = deptByCode.get(def.deptCode);
      if (!member) {
        member = await Staff.create({
          staffId: def.staffId,
          name: def.name,
          email: def.email,
          phone: def.phone,
          role: def.role,
          department: dept.name,
          departmentId: dept._id,
          shift: def.shift,
          status: def.status,
          passwordHash: await bcrypt.hash(seedPassword, 10),
        });
      }
      staffList.push(member);
    }

    // 6b. Staff task assignments
    const taskDefs = [
      { staffId: "STF-101", title: "Complete morning ICU rounds", department: "Critical Care", priority: "High", status: "In Progress", due: "10:30 AM" },
      { staffId: "STF-101", title: "Update patient care observations", department: "Critical Care", priority: "Medium", status: "Pending", due: "12:00 PM" },
      { staffId: "STF-108", title: "Verify emergency ward equipment", department: "Critical Care", priority: "High", status: "Pending", due: "11:00 AM" },
      { staffId: "STF-112", title: "Prepare admission documents", department: "General Medicine", priority: "Medium", status: "In Progress", due: "2:00 PM" },
      { staffId: "STF-104", title: "Restock general ward supplies", department: "General Medicine", priority: "Low", status: "Pending", due: "4:30 PM" },
    ];

    for (const taskDef of taskDefs) {
      const member = await Staff.findOne({ staffId: taskDef.staffId });
      if (!member) continue;

      const exists = await StaffTask.findOne({
        assignedTo: member._id,
        title: taskDef.title,
      });
      if (!exists) {
        await StaffTask.create({
          assignedTo: member._id,
          title: taskDef.title,
          department: taskDef.department,
          priority: taskDef.priority,
          status: taskDef.status,
          due: taskDef.due,
          createdBy: "Seed Administrator",
        });
      }
    }

    // 7. Wards (12 wards whose capacities sum to 100 beds)
    const wardDefs = [
      { wardCode: "WRD-GEN-A", name: "General Ward A", wardType: "General", deptCode: "GENM", floor: "First Floor", capacity: 12 },
      { wardCode: "WRD-GEN-B", name: "General Ward B", wardType: "General", deptCode: "GENM", floor: "First Floor", capacity: 10 },
      { wardCode: "WRD-GEN-C", name: "Ortho Recovery Ward", wardType: "General", deptCode: "ORTH", floor: "Second Floor", capacity: 10 },
      { wardCode: "WRD-GEN-D", name: "Pediatric Ward", wardType: "General", deptCode: "PEDS", floor: "First Floor", capacity: 10 },
      { wardCode: "WRD-GEN-E", name: "Neuro Observation Ward", wardType: "General", deptCode: "NEUR", floor: "Third Floor", capacity: 8 },
      { wardCode: "WRD-ICU-A", name: "Medical ICU", wardType: "ICU", deptCode: "CRIT", floor: "Third Floor", capacity: 8 },
      { wardCode: "WRD-ICU-B", name: "Cardiac ICU", wardType: "ICU", deptCode: "CARD", floor: "Second Floor", capacity: 6 },
      { wardCode: "WRD-ICU-C", name: "Neuro ICU", wardType: "ICU", deptCode: "NEUR", floor: "Third Floor", capacity: 6 },
      { wardCode: "WRD-EMG-A", name: "Emergency Triage Bay", wardType: "Emergency", deptCode: "EMER", floor: "Ground Floor", capacity: 8 },
      { wardCode: "WRD-EMG-B", name: "Trauma Stabilization", wardType: "Emergency", deptCode: "EMER", floor: "Ground Floor", capacity: 8 },
      { wardCode: "WRD-PVT-A", name: "Private Suites East", wardType: "Private", deptCode: "CARD", floor: "Fourth Floor", capacity: 7 },
      { wardCode: "WRD-PVT-B", name: "Private Suites West", wardType: "Private", deptCode: "GENM", floor: "Fourth Floor", capacity: 7 },
    ];
    const wards = [];
    for (const def of wardDefs) {
      let ward = await Ward.findOne({ wardCode: def.wardCode });
      const dept = deptByCode.get(def.deptCode);
      if (!ward) {
        ward = await Ward.create({
          wardCode: def.wardCode,
          name: def.name,
          wardType: def.wardType,
          departmentId: dept._id,
          hospitalId: primaryHospital._id,
          floor: def.floor,
          capacity: def.capacity,
          isActive: true,
        });
      }
      wards.push(ward);
    }

    // 8. Beds (100 beds distributed across the 12 wards)
    const beds = [];
    let bedCounter = 1;
    for (const ward of wards) {
      for (let i = 0; i < ward.capacity; i++) {
        const bedNumber = `BED-${String(bedCounter).padStart(3, "0")}`;
        bedCounter += 1;
        let bed = await Bed.findOne({ bedNumber });
        if (!bed) {
          bed = await Bed.create({
            bedNumber,
            ward: ward.name,
            wardId: ward._id,
            departmentId: ward.departmentId,
            hospitalId: primaryHospital._id,
            type: ward.wardType,
            status: "Available",
            currentPatientId: null,
            currentAdmissionId: null,
          });
        }
        beds.push(bed);
      }
    }

    // 9. Patients (40 fictional patients)
    const firstNames = [
      "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan", "Krishna", "Ishaan",
      "Diya", "Saanvi", "Ananya", "Aadhya", "Pari", "Myra", "Riya", "Kavya", "Navya", "Ira",
      "Rohan", "Karan", "Prakash", "Mohan", "Sanjay", "Nitin", "Harish", "Vinay", "Deepak", "Tarun",
      "Shruti", "Neha", "Snehal", "Archana", "Rekha", "Geeta", "Savita", "Chitra", "Radha", "Uma",
    ];
    const lastNames = [
      "Patil", "Kulkarni", "Sharma", "Nair", "Gowda", "Desai", "Joshi", "Rao", "Hegde", "Menon",
    ];
    const cities = [
      "Indiranagar, Bengaluru", "Jayanagar, Bengaluru", "Malleshwaram, Bengaluru",
      "Koramangala, Bengaluru", "Rajajinagar, Bengaluru", "Whitefield, Bengaluru",
      "JP Nagar, Bengaluru", "Hebbal, Bengaluru",
    ];
    const bloodGroups = ["O+", "A+", "B+", "AB+", "O-", "A-", "B-", "AB-"];
    const histories = [
      "Fictional history: Mild seasonal allergies.",
      "Fictional history: Controlled hypertension.",
      "Fictional history: Type 2 diabetes (managed).",
      "Fictional history: No chronic conditions reported.",
      "Fictional history: Prior ankle fracture recovery.",
    ];

    const patients = [];
    for (let i = 0; i < 40; i++) {
      const code = `PAT-${1001 + i}`;
      const email = `patient${i + 1}@caresync.local`;
      let patient = await Patient.findOne({ email });
      if (!patient) {
        const age = 19 + ((i * 3) % 58);
        const birthYear = 2026 - age;
        const gender = i % 15 === 14 ? "Other" : i % 2 === 0 ? "Male" : "Female";
        patient = await Patient.create({
          patientCode: code,
          fullName: `${firstNames[i]} ${lastNames[i % lastNames.length]}`,
          email,
          password: await bcrypt.hash(seedPassword, 10),
          phone: `9800004${String(i + 1).padStart(3, "0")}`,
          age,
          dateOfBirth: `${birthYear}-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
          gender,
          address: `${10 + i} Cross Road, ${cities[i % cities.length]}`,
          bloodGroup: bloodGroups[i % bloodGroups.length],
          medicalHistory: histories[i % histories.length],
          emergencyContact: {
            name: `Kin of ${firstNames[i]}`,
            phone: `9800005${String(i + 1).padStart(3, "0")}`,
            relationship: i % 2 === 0 ? "Spouse" : "Parent",
          },
        });
      }
      patients.push(patient);
    }

    // 10. Active Admissions (15) -> linked atomically to 15 distinct beds & patients PAT-1001..PAT-1015
    const targetBedIndices = [0, 1, 12, 22, 32, 42, 50, 51, 58, 64, 70, 78, 86, 93, 94];
    const admissionReasons = [
      "Post-operative inpatient monitoring",
      "Acute chest pain evaluation",
      "Severe dehydration & IV fluids",
      "Fracture stabilization care",
      "Neurological observation",
      "Respiratory distress management",
      "Cardiac telemetry monitoring",
      "Intensive septic care",
      "Post-stroke ICU care",
      "Emergency trauma stabilization",
      "Acute febrile illness observation",
      "Private inpatient recovery",
      "Cardiac recovery suite stay",
      "Orthopedic post-surgery recovery",
      "Extended observation inpatient stay",
    ];
    const priorities = ["Routine", "Urgent", "Critical"];
    const admissions = [];

    for (let i = 0; i < 15; i++) {
      const admissionCode = `ADM-SEED-${String(i + 1).padStart(3, "0")}`;
      let adm = await Admission.findOne({ admissionCode });
      if (!adm) {
        const bed = beds[targetBedIndices[i]];
        const patient = patients[i];
        const doctor = doctors[i % doctors.length];
        const staffActor = staffList[i % staffList.length];

        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => {
            const claimed = await Bed.findOneAndUpdate(
              { _id: bed._id, status: "Available", currentAdmissionId: null },
              { $set: { status: "Occupied", currentPatientId: patient._id } },
              { new: true, session }
            );
            if (!claimed) {
              throw new Error(`Expected bed ${bed.bedNumber} to be Available for ${admissionCode}`);
            }

            const [createdAdm] = await Admission.create(
              [
                {
                  admissionCode,
                  patientId: patient._id,
                  attendingDoctorId: doctor._id,
                  departmentId: claimed.departmentId,
                  wardId: claimed.wardId,
                  bedId: claimed._id,
                  bedNumber: claimed.bedNumber,
                  admittedBy: {
                    userId: staffActor._id.toString(),
                    name: staffActor.name,
                    role: "staff",
                  },
                  admissionReason: admissionReasons[i],
                  diagnosis: `Fictional diagnosis #${i + 1}`,
                  priority: priorities[i % priorities.length],
                  status: "Admitted",
                  admittedAt: hoursAgo(48 - i * 2),
                  history: [
                    {
                      status: "Admitted",
                      bedId: claimed._id,
                      bedNumber: claimed.bedNumber,
                      changedBy: staffActor.name,
                      changedByRole: "staff",
                      note: `Initial admission allocated to ${claimed.bedNumber}`,
                      timestamp: hoursAgo(48 - i * 2),
                    },
                  ],
                },
              ],
              { session }
            );

            await Bed.findByIdAndUpdate(
              claimed._id,
              { $set: { currentAdmissionId: createdAdm._id } },
              { session }
            );

            adm = createdAdm;
          });
        } finally {
          await session.endSession();
        }
      }
      admissions.push(adm);
    }

    // 11. Appointments (60)
    const apptTimes = ["10:00", "11:30", "14:00", "15:30"];
    const apptTypes = ["Consultation", "Follow-up", "Diagnostic Review", "Routine Checkup"];
    const apptStatuses = [
      "Waiting", "Waiting", "Confirmed", "Confirmed", "Completed", "Completed", "Completed", "Cancelled", "Rejected",
    ];
    const appointments = [];
    for (let i = 0; i < 60; i++) {
      const patient = patients[i % patients.length];
      const doctor = doctors[i % doctors.length];
      const status = apptStatuses[i % apptStatuses.length];
      const offset = status === "Completed" ? -((i % 14) + 1) : (i % 14) + 1;
      const appointmentDate = dateOffsetDays(offset);
      const appointmentTime = apptTimes[i % apptTimes.length];

      let appt = await Appointment.findOne({
        patientId: patient._id,
        doctorId: doctor._id,
        appointmentDate,
        appointmentTime,
      });
      if (!appt) {
        appt = await Appointment.create({
          patientId: patient._id,
          doctorId: doctor._id,
          appointmentDate,
          appointmentTime,
          type: apptTypes[i % apptTypes.length],
          reason: `Fictional visit reason #${i + 1}`,
          status,
        });
      }
      appointments.push(appt);
    }

    // 12. Medical Records (30)
    const recordTypes = ["Consultation", "Lab Report", "Imaging", "Discharge Summary", "Other"];
    const medicalRecords = [];
    for (let i = 0; i < 30; i++) {
      const recordCode = `MR-SEED-${String(i + 1).padStart(3, "0")}`;
      let mr = await MedicalRecord.findOne({ recordCode });
      if (!mr) {
        const patient = patients[i % patients.length];
        const doctor = doctors[i % doctors.length];
        const appt = appointments[i % appointments.length];
        mr = await MedicalRecord.create({
          recordCode,
          patientId: patient._id,
          doctorId: doctor._id,
          departmentId: doctor.departmentId,
          departmentName: doctor.specialization,
          appointmentId: appt._id,
          admissionId: i < 10 ? admissions[i]._id : null,
          recordType: recordTypes[i % recordTypes.length],
          title: `${recordTypes[i % recordTypes.length]} Report #${i + 1}`,
          summary: `Fictional clinical summary entry #${i + 1} for CareSync dev testing.`,
          details: "Synthetic evaluation findings generated strictly for software validation.",
          diagnosis: `Fictional assessment #${i + 1}`,
          vitals: {
            bloodPressure: `${115 + (i % 20)}/${75 + (i % 10)} mmHg`,
            heartRate: `${70 + (i % 18)} bpm`,
            temperature: `${(98.2 + (i % 4) * 0.4).toFixed(1)} F`,
            oxygenSaturation: `${96 + (i % 4)}%`,
          },
          patientVisible: i < 27,
          recordedAt: hoursAgo(24 * ((i % 15) + 1)),
        });
      }
      medicalRecords.push(mr);
    }

    // 13. Prescriptions (20)
    const medCatalog = [
      { name: "Paracetamol", dosage: "500mg", frequency: "Twice daily", duration: "5 days", instructions: "Take after meals" },
      { name: "Atorvastatin", dosage: "10mg", frequency: "Once nightly", duration: "30 days", instructions: "Bedtime dose" },
      { name: "Metformin", dosage: "500mg", frequency: "Once daily", duration: "30 days", instructions: "With breakfast" },
      { name: "Pantoprazole", dosage: "40mg", frequency: "Once daily", duration: "14 days", instructions: "Before breakfast" },
      { name: "Azithromycin", dosage: "500mg", frequency: "Once daily", duration: "3 days", instructions: "Complete full course" },
    ];
    const rxStatuses = ["Active", "Active", "Completed", "Discontinued"];
    const prescriptions = [];
    for (let i = 0; i < 20; i++) {
      const prescriptionCode = `RX-SEED-${String(i + 1).padStart(3, "0")}`;
      let rx = await Prescription.findOne({ prescriptionCode });
      if (!rx) {
        const patient = patients[i % patients.length];
        const doctor = doctors[i % doctors.length];
        rx = await Prescription.create({
          prescriptionCode,
          patientId: patient._id,
          doctorId: doctor._id,
          appointmentId: appointments[i % appointments.length]._id,
          admissionId: i < 8 ? admissions[i]._id : null,
          diagnosis: `Fictional outpatient diagnosis #${i + 1}`,
          medications: [medCatalog[i % medCatalog.length], medCatalog[(i + 1) % medCatalog.length]],
          notes: "Fictional medication schedule for CareSync dev testing.",
          status: rxStatuses[i % rxStatuses.length],
          patientVisible: true,
          prescribedAt: hoursAgo(12 * (i + 1)),
        });
      }
      prescriptions.push(rx);
    }

    // 14. Notifications (30) across all roles + targeted recipients
    const notificationSpecs = [
      ...Array.from({ length: 6 }, (_, i) => ({
        title: `[SEED-N-${i + 1}] Admin Operations Update #${i + 1}`,
        message: `Fictional admin bulletin #${i + 1}: Review ward utilization and shift logs.`,
        type: i % 2 === 0 ? "warning" : "info",
        targetRole: "admin",
        recipientId: admins[i % admins.length]._id,
        recipientModel: "Admin",
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        title: `[SEED-N-${i + 7}] Clinical Consultation Notice #${i + 1}`,
        message: `Fictional doctor reminder #${i + 1}: Review scheduled patient appointments.`,
        type: i % 3 === 0 ? "info" : "success",
        targetRole: "doctor",
        recipientId: doctors[i % doctors.length]._id,
        recipientModel: "Doctor",
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        title: `[SEED-N-${i + 15}] Ward Shift Coordination #${i + 1}`,
        message: `Fictional staff coordination alert #${i + 1}: Verify shift handovers and bed status.`,
        type: i % 2 === 0 ? "info" : "warning",
        targetRole: "staff",
        recipientId: staffList[i % staffList.length]._id,
        recipientModel: "Staff",
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        title: `[SEED-N-${i + 23}] Patient Care Update #${i + 1}`,
        message: `Fictional patient reminder #${i + 1}: Check upcoming appointments and prescriptions.`,
        type: "info",
        targetRole: "patient",
        recipientId: patients[i % patients.length]._id,
        recipientModel: "Patient",
      })),
      {
        title: "[SEED-N-29] CareSync Maintenance Window",
        message: "Scheduled fictional system check completed cleanly.",
        type: "success",
        targetRole: "all",
        recipientId: null,
        recipientModel: null,
      },
      {
        title: "[SEED-N-30] Referral Network Sync",
        message: "External hospital reported availability has been updated for testing.",
        type: "info",
        targetRole: "all",
        recipientId: null,
        recipientModel: null,
      },
    ];

    for (const spec of notificationSpecs) {
      const exists = await Notification.exists({
        title: spec.title,
        targetRole: spec.targetRole,
        recipientId: spec.recipientId,
      });
      if (!exists) {
        await Notification.create(spec);
      }
    }

    // 15. Hospital Referrals (10 across all statuses)
    // Distinct patients PAT-1016..PAT-1025 so no duplicate active referrals occur.
    const referralSpecs = [
      { code: "REF-SEED-001", pIdx: 15, hospIdx: 0, cat: "ICU", status: "Pending", reserved: false, priority: "Critical", reason: "Need specialized cardiac ICU ventilator support." },
      { code: "REF-SEED-002", pIdx: 16, hospIdx: 1, cat: "General Ward", status: "Pending", reserved: false, priority: "Routine", reason: "Requested partner ward transfer closer to family." },
      { code: "REF-SEED-003", pIdx: 17, hospIdx: 0, cat: "Emergency", status: "Accepted", reserved: true, priority: "Critical", reason: "Acute trauma stabilization capacity at partner center." },
      { code: "REF-SEED-004", pIdx: 18, hospIdx: 1, cat: "Private Room", status: "Accepted", reserved: true, priority: "Urgent", reason: "Post-op orthopedic observation in private suite." },
      { code: "REF-SEED-005", pIdx: 19, hospIdx: 0, cat: "ICU", status: "Transfer In Progress", reserved: true, priority: "Critical", reason: "ICU bed confirmed; ambulance dispatch underway." },
      { code: "REF-SEED-006", pIdx: 20, hospIdx: 1, cat: "General Ward", status: "Transfer In Progress", reserved: true, priority: "Urgent", reason: "Medical ward transfer currently in transit." },
      { code: "REF-SEED-007", pIdx: 21, hospIdx: 0, cat: "Private Room", status: "Completed", reserved: true, priority: "Routine", reason: "Completed step-down private suite referral." },
      { code: "REF-SEED-008", pIdx: 22, hospIdx: 2, cat: "ICU", status: "Completed", reserved: true, priority: "Urgent", reason: "Completed neurology ICU partner admission." },
      { code: "REF-SEED-009", pIdx: 23, hospIdx: 1, cat: "ICU", status: "Rejected", reserved: false, priority: "Critical", reason: "Partner ICU capacity reached zero upon re-check." },
      { code: "REF-SEED-010", pIdx: 24, hospIdx: 2, cat: "Emergency", status: "Cancelled", reserved: false, priority: "Urgent", reason: "Cancelled by CareSync doctor after stabilization." },
    ];

    for (let i = 0; i < referralSpecs.length; i++) {
      const spec = referralSpecs[i];
      const existing = await Referral.findOne({ referralCode: spec.code });
      if (!existing) {
        const patient = patients[spec.pIdx];
        const destHosp = externalHospitals[spec.hospIdx];
        const doctor = doctors[i % doctors.length];
        const coordinator = staffList[i % staffList.length];

        const history = [
          {
            status: "Pending",
            changedBy: doctor.name,
            changedByRole: "doctor",
            note: "Referral initiated; awaiting partner confirmation.",
            timestamp: hoursAgo(24 - i),
          },
        ];
        if (spec.status !== "Pending") {
          if (["Transfer In Progress", "Completed"].includes(spec.status)) {
            history.push({
              status: "Accepted",
              changedBy: coordinator.name,
              changedByRole: "staff",
              note: "Availability verified and bed reserved.",
              timestamp: hoursAgo(18 - i),
            });
          }
          history.push({
            status: spec.status,
            changedBy: coordinator.name,
            changedByRole: "staff",
            note: `Referral transitioned to ${spec.status}.`,
            timestamp: hoursAgo(10 - Math.min(9, i)),
          });
        }

        await Referral.create({
          referralCode: spec.code,
          patientId: patient._id,
          sourceHospitalId: primaryHospital._id,
          destinationHospitalId: destHosp._id,
          requiredBedCategory: spec.cat,
          referralReason: spec.reason,
          clinicalPriority: spec.priority,
          referredBy: {
            userId: doctor._id.toString(),
            name: doctor.name,
            role: "doctor",
          },
          status: spec.status,
          bedReserved: spec.reserved,
          availabilityCheckedAt: hoursAgo(12),
          availabilityNote: spec.reserved
            ? `1 ${spec.cat} bed confirmed & reserved at ${destHosp.name}.`
            : "Reported availability checked; bed not reserved.",
          decisionNotes: spec.status === "Pending" ? "" : `Seeded ${spec.status} state.`,
          partnerContactName: spec.status === "Pending" ? "" : "Partner Admissions Desk",
          requestedAt: hoursAgo(24 - i),
          history,
        });
      }
    }

    // Print collection summary (zero secrets/passwords)
    const counts = {
      hospitals: await Hospital.countDocuments(),
      hospitalbedavailabilities: await HospitalBedAvailability.countDocuments(),
      departments: await Department.countDocuments(),
      wards: await Ward.countDocuments(),
      admins: await Admin.countDocuments(),
      doctors: await Doctor.countDocuments(),
      staffs: await Staff.countDocuments(),
      patients: await Patient.countDocuments(),
      beds: await Bed.countDocuments(),
      bedsOccupied: await Bed.countDocuments({ status: "Occupied" }),
      bedsAvailable: await Bed.countDocuments({ status: "Available" }),
      admissions: await Admission.countDocuments(),
      appointments: await Appointment.countDocuments(),
      medicalrecords: await MedicalRecord.countDocuments(),
      prescriptions: await Prescription.countDocuments(),
      notifications: await Notification.countDocuments(),
      referrals: await Referral.countDocuments(),
    };

    console.log("SEED_COMPLETE:", JSON.stringify(counts, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("SEED_FAILED:", err.message);
  process.exitCode = 1;
});
