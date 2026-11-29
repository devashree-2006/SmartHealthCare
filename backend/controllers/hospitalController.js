const mongoose = require("mongoose");
const Bed = require("../models/Bed");
const Hospital = require("../models/Hospital");
const HospitalBedAvailability = require("../models/HospitalBedAvailability");
const { BED_CATEGORIES } = require("../models/HospitalBedAvailability");
const Referral = require("../models/Referral");
const logActivity = require("../utils/logActivity");

const STALE_THRESHOLD_HOURS = 6;

const INTERNAL_TO_STANDARD_CATEGORY = {
  General: "General Ward",
  ICU: "ICU",
  Emergency: "Emergency",
  Private: "Private Room",
};

const STANDARD_TO_INTERNAL_CATEGORY = {
  "General Ward": "General",
  ICU: "ICU",
  Emergency: "Emergency",
  "Private Room": "Private",
};

const normalizeDepartments = (departments) => {
  if (Array.isArray(departments)) {
    return [
      ...new Set(
        departments
          .map((item) => String(item || "").trim())
          .filter(Boolean)
      ),
    ];
  }
  if (typeof departments === "string") {
    return [
      ...new Set(
        departments
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ];
  }
  return [];
};

const toRadians = (deg) => (deg * Math.PI) / 180;

const calculateDistanceKm = (origin, hospital) => {
  const lat1 = origin?.lat;
  const lng1 = origin?.lng;
  const lat2 = hospital?.coordinates?.lat;
  const lng2 = hospital?.coordinates?.lng;

  if (
    typeof lat1 === "number" &&
    typeof lng1 === "number" &&
    typeof lat2 === "number" &&
    typeof lng2 === "number"
  ) {
    const R = 6371;
    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(2));
  }

  if (typeof hospital?.distanceKm === "number") {
    return Number(hospital.distanceKm.toFixed(2));
  }

  return null;
};

const computeStaleStatus = (record) => {
  const updatedAt = record.lastUpdatedAt
    ? new Date(record.lastUpdatedAt)
    : record.updatedAt
    ? new Date(record.updatedAt)
    : null;
  if (!updatedAt) return true;
  const ageHours = (Date.now() - updatedAt.getTime()) / (1000 * 60 * 60);
  return ageHours >= STALE_THRESHOLD_HOURS || record.verificationStatus === "Stale";
};

const ensureInternalHospital = async () => {
  let internal = await Hospital.findOne({ isInternal: true });
  if (!internal) {
    internal = await Hospital.findOneAndUpdate(
      { hospitalCode: "CARESYNC-MAIN" },
      {
        $setOnInsert: {
          hospitalCode: "CARESYNC-MAIN",
          name: "CareSync Main Hospital",
          normalizedName: "caresync main hospital",
          isInternal: true,
          address: "CareSync Medical Campus, Main Block",
          location: "Central Campus",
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
        },
      },
      { upsert: true, new: true }
    );
  }
  return internal;
};

const buildInternalBedSummary = async () => {
  const beds = await Bed.find();
  const summaryMap = {
    "General Ward": { category: "General Ward", totalBeds: 0, occupiedBeds: 0, availableBeds: 0, maintenanceBeds: 0 },
    ICU: { category: "ICU", totalBeds: 0, occupiedBeds: 0, availableBeds: 0, maintenanceBeds: 0 },
    Emergency: { category: "Emergency", totalBeds: 0, occupiedBeds: 0, availableBeds: 0, maintenanceBeds: 0 },
    "Private Room": { category: "Private Room", totalBeds: 0, occupiedBeds: 0, availableBeds: 0, maintenanceBeds: 0 },
    Other: { category: "Other", totalBeds: 0, occupiedBeds: 0, availableBeds: 0, maintenanceBeds: 0 },
  };

  for (const bed of beds) {
    const standardCat = INTERNAL_TO_STANDARD_CATEGORY[bed.type] || "Other";
    const entry = summaryMap[standardCat];
    entry.totalBeds += 1;
    if (bed.status === "Occupied") {
      entry.occupiedBeds += 1;
    } else if (bed.status === "Available") {
      entry.availableBeds += 1;
    } else if (bed.status === "Maintenance") {
      entry.maintenanceBeds += 1;
    }
  }

  return Object.values(summaryMap);
};

const formatActor = (req) => {
  const user = req.session?.user;
  if (!user) return "System";
  if (user.role === "admin") return user.email || "Administrator";
  return `${user.role.toUpperCase()} (${user.id})`;
};

// GET /api/hospitals/internal/beds
exports.getInternalBedSummary = async (_req, res) => {
  try {
    const internalHospital = await ensureInternalHospital();
    const categories = await buildInternalBedSummary();
    const totals = categories.reduce(
      (acc, item) => ({
        totalBeds: acc.totalBeds + item.totalBeds,
        occupiedBeds: acc.occupiedBeds + item.occupiedBeds,
        availableBeds: acc.availableBeds + item.availableBeds,
      }),
      { totalBeds: 0, occupiedBeds: 0, availableBeds: 0 }
    );

    res.json({
      hospital: internalHospital,
      categories,
      totals,
      lastUpdatedAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/hospitals
exports.listHospitals = async (req, res) => {
  try {
    const internalHospital = await ensureInternalHospital();
    const role = req.session?.user?.role;
    const includeInactive =
      req.query.includeInactive === "true" && ["admin", "staff"].includes(role);

    const filter = includeInactive ? {} : { isActive: true };
    const hospitals = await Hospital.find(filter).sort({
      isInternal: -1,
      name: 1,
    });

    const externalIds = hospitals
      .filter((h) => !h.isInternal)
      .map((h) => h._id);

    const [availabilities, internalCategories] = await Promise.all([
      HospitalBedAvailability.find({ hospitalId: { $in: externalIds } }),
      buildInternalBedSummary(),
    ]);

    const availabilityByHospital = new Map();
    for (const item of availabilities) {
      const key = item.hospitalId.toString();
      if (!availabilityByHospital.has(key)) {
        availabilityByHospital.set(key, []);
      }
      const isStale = computeStaleStatus(item);
      availabilityByHospital.get(key).push({
        ...item.toObject(),
        isStale,
        effectiveVerificationStatus: isStale
          ? "Stale"
          : item.verificationStatus,
      });
    }

    const formatted = hospitals.map((hospital) => {
      const obj = hospital.toObject();
      if (hospital.isInternal) {
        obj.bedAvailability = internalCategories.map((cat) => ({
          hospitalId: hospital._id,
          category: cat.category,
          totalBeds: cat.totalBeds,
          occupiedBeds: cat.occupiedBeds,
          availableBeds: cat.availableBeds,
          lastUpdatedAt: new Date(),
          verificationStatus: "Verified",
          effectiveVerificationStatus: "Verified",
          isStale: false,
          dataSource: "CareSync Live Inventory",
          isReportedOnly: false,
        }));
      } else {
        obj.bedAvailability =
          availabilityByHospital.get(hospital._id.toString()) || [];
      }

      obj.totalBeds = obj.bedAvailability.reduce(
        (sum, item) => sum + item.totalBeds,
        0
      );
      obj.availableBeds = obj.bedAvailability.reduce(
        (sum, item) => sum + item.availableBeds,
        0
      );
      obj.distanceFromMainKm = hospital.isInternal
        ? 0
        : calculateDistanceKm(internalHospital.coordinates, hospital);
      return obj;
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/hospitals (admin only)
exports.createHospital = async (req, res) => {
  try {
    const {
      hospitalCode,
      name,
      address,
      location,
      coordinates,
      distanceKm,
      contactNumber,
      contactEmail,
      departments,
      apiIntegration,
      initialAvailability,
    } = req.body || {};

    if (!name?.trim() || !address?.trim() || !location?.trim() || !contactNumber?.trim()) {
      return res.status(400).json({
        message: "Hospital name, address, location, and contact number are required.",
      });
    }

    const normalizedName = name.trim().toLowerCase();
    const generatedCode =
      hospitalCode?.trim().toUpperCase() ||
      `HOSP-${Date.now().toString(36).toUpperCase()}`;

    const duplicate = await Hospital.findOne({
      $or: [{ normalizedName }, { hospitalCode: generatedCode }],
    });

    if (duplicate) {
      return res.status(409).json({
        message: "A hospital with this name or hospital code already exists.",
      });
    }

    const parsedLat =
      coordinates?.lat !== "" &&
      coordinates?.lat !== undefined &&
      coordinates?.lat !== null
        ? Number(coordinates.lat)
        : null;
    const parsedLng =
      coordinates?.lng !== "" &&
      coordinates?.lng !== undefined &&
      coordinates?.lng !== null
        ? Number(coordinates.lng)
        : null;
    const parsedDistance =
      distanceKm !== "" && distanceKm !== undefined && distanceKm !== null
        ? Number(distanceKm)
        : null;

    if (
      (parsedLat !== null && Number.isNaN(parsedLat)) ||
      (parsedLng !== null && Number.isNaN(parsedLng)) ||
      (parsedDistance !== null && (Number.isNaN(parsedDistance) || parsedDistance < 0))
    ) {
      return res.status(400).json({
        message: "Coordinates and distance must be valid numbers.",
      });
    }

    const hospital = await Hospital.create({
      hospitalCode: generatedCode,
      name: name.trim(),
      normalizedName,
      isInternal: false,
      address: address.trim(),
      location: location.trim(),
      coordinates: { lat: parsedLat, lng: parsedLng },
      distanceKm: parsedDistance,
      contactNumber: contactNumber.trim(),
      contactEmail: contactEmail?.trim() || "",
      departments: normalizeDepartments(departments),
      isActive: true,
      apiIntegration: {
        enabled: Boolean(apiIntegration?.enabled),
        providerType: apiIntegration?.providerType || "manual",
        endpointUrl: apiIntegration?.endpointUrl?.trim() || "",
      },
      createdBy: formatActor(req),
    });

    if (Array.isArray(initialAvailability) && initialAvailability.length > 0) {
      for (const item of initialAvailability) {
        if (!BED_CATEGORIES.includes(item.category)) continue;
        const total = Number(item.totalBeds ?? 0);
        const occupied = Number(item.occupiedBeds ?? 0);
        if (
          Number.isInteger(total) &&
          Number.isInteger(occupied) &&
          total >= 0 &&
          occupied >= 0 &&
          occupied <= total
        ) {
          await HospitalBedAvailability.create({
            hospitalId: hospital._id,
            category: item.category,
            totalBeds: total,
            occupiedBeds: occupied,
            availableBeds: total - occupied,
            verificationStatus: "Verified",
            dataSource: "Manual Admin Update",
            isReportedOnly: true,
            updatedBy: {
              id: req.session.user.id,
              name: formatActor(req),
              role: "admin",
            },
          });
        }
      }
    }

    await logActivity({
      action: "CREATE",
      module: "External Hospitals",
      description: `Registered partner hospital ${hospital.name} (${hospital.hospitalCode})`,
      recordId: hospital._id.toString(),
      performedBy: formatActor(req),
    });

    res.status(201).json(hospital);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/hospitals/:id (admin only)
exports.updateHospital = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid hospital ID." });
    }

    const hospital = await Hospital.findById(id);
    if (!hospital) {
      return res.status(404).json({ message: "Hospital not found." });
    }

    const {
      name,
      address,
      location,
      coordinates,
      distanceKm,
      contactNumber,
      contactEmail,
      departments,
      isActive,
      apiIntegration,
    } = req.body || {};

    if (name !== undefined) {
      const trimmed = name.trim();
      if (!trimmed) {
        return res.status(400).json({ message: "Hospital name cannot be empty." });
      }
      const duplicate = await Hospital.findOne({
        normalizedName: trimmed.toLowerCase(),
        _id: { $ne: id },
      });
      if (duplicate) {
        return res.status(409).json({
          message: "Another hospital with this name already exists.",
        });
      }
      hospital.name = trimmed;
      hospital.normalizedName = trimmed.toLowerCase();
    }

    if (address !== undefined) hospital.address = address.trim();
    if (location !== undefined) hospital.location = location.trim();
    if (contactNumber !== undefined) hospital.contactNumber = contactNumber.trim();
    if (contactEmail !== undefined) hospital.contactEmail = contactEmail.trim();
    if (departments !== undefined) {
      hospital.departments = normalizeDepartments(departments);
    }

    if (coordinates !== undefined) {
      const parsedLat =
        coordinates?.lat !== "" &&
        coordinates?.lat !== undefined &&
        coordinates?.lat !== null
          ? Number(coordinates.lat)
          : null;
      const parsedLng =
        coordinates?.lng !== "" &&
        coordinates?.lng !== undefined &&
        coordinates?.lng !== null
          ? Number(coordinates.lng)
          : null;
      if (
        (parsedLat !== null && Number.isNaN(parsedLat)) ||
        (parsedLng !== null && Number.isNaN(parsedLng))
      ) {
        return res.status(400).json({ message: "Invalid coordinates." });
      }
      hospital.coordinates = { lat: parsedLat, lng: parsedLng };
    }

    if (distanceKm !== undefined) {
      const parsedDistance =
        distanceKm !== "" && distanceKm !== null ? Number(distanceKm) : null;
      if (
        parsedDistance !== null &&
        (Number.isNaN(parsedDistance) || parsedDistance < 0)
      ) {
        return res.status(400).json({ message: "Invalid distance value." });
      }
      hospital.distanceKm = parsedDistance;
    }

    if (isActive !== undefined && !hospital.isInternal) {
      hospital.isActive = Boolean(isActive);
    }

    if (apiIntegration !== undefined) {
      hospital.apiIntegration = {
        enabled: Boolean(apiIntegration.enabled),
        providerType: apiIntegration.providerType || hospital.apiIntegration?.providerType || "manual",
        endpointUrl: apiIntegration.endpointUrl?.trim() || "",
        lastSyncedAt: hospital.apiIntegration?.lastSyncedAt || null,
      };
    }

    await hospital.save();

    await logActivity({
      action: "UPDATE",
      module: "External Hospitals",
      description: `Updated hospital ${hospital.name}`,
      recordId: hospital._id.toString(),
      performedBy: formatActor(req),
    });

    res.json(hospital);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PATCH /api/hospitals/:id/status (admin only)
exports.toggleHospitalStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid hospital ID." });
    }

    const hospital = await Hospital.findById(id);
    if (!hospital) {
      return res.status(404).json({ message: "Hospital not found." });
    }
    if (hospital.isInternal) {
      return res.status(400).json({
        message: "CareSync Main Hospital cannot be deactivated.",
      });
    }

    hospital.isActive =
      typeof req.body?.isActive === "boolean"
        ? req.body.isActive
        : !hospital.isActive;
    await hospital.save();

    await logActivity({
      action: "UPDATE",
      module: "External Hospitals",
      description: `${hospital.isActive ? "Activated" : "Deactivated"} hospital ${hospital.name}`,
      recordId: hospital._id.toString(),
      performedBy: formatActor(req),
    });

    res.json(hospital);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE /api/hospitals/:id (admin only)
exports.deleteHospital = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid hospital ID." });
    }

    const hospital = await Hospital.findById(id);
    if (!hospital) {
      return res.status(404).json({ message: "Hospital not found." });
    }
    if (hospital.isInternal) {
      return res.status(400).json({
        message: "CareSync Main Hospital cannot be deleted.",
      });
    }

    const activeReferrals = await Referral.countDocuments({
      $or: [{ destinationHospitalId: id }, { sourceHospitalId: id }],
      status: { $in: ["Pending", "Accepted", "Transfer In Progress"] },
    });

    if (activeReferrals > 0) {
      return res.status(409).json({
        message:
          "Cannot delete hospital with active referrals. Deactivate the hospital instead.",
      });
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await HospitalBedAvailability.deleteMany({ hospitalId: id }).session(
          session
        );
        await Hospital.findByIdAndDelete(id).session(session);
      });
    } finally {
      await session.endSession();
    }

    await logActivity({
      action: "DELETE",
      module: "External Hospitals",
      description: `Deleted hospital ${hospital.name}`,
      recordId: id,
      performedBy: formatActor(req),
    });

    res.json({ message: "Hospital deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/hospitals/:id/availability (admin, staff)
exports.upsertHospitalBedAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid hospital ID." });
    }

    const {
      category,
      totalBeds,
      occupiedBeds,
      verificationStatus = "Verified",
      dataSource,
      notes = "",
    } = req.body || {};

    if (!BED_CATEGORIES.includes(category)) {
      return res.status(400).json({
        message: `Invalid bed category. Supported categories: ${BED_CATEGORIES.join(", ")}.`,
      });
    }

    const total = Number(totalBeds);
    const occupied = Number(occupiedBeds);
    if (
      !Number.isInteger(total) ||
      total < 0 ||
      !Number.isInteger(occupied) ||
      occupied < 0
    ) {
      return res.status(400).json({
        message: "Total beds and occupied beds must be non-negative whole numbers.",
      });
    }

    if (occupied > total) {
      return res.status(400).json({
        message: "Occupied beds cannot exceed total bed capacity.",
      });
    }

    const hospital = await Hospital.findById(id);
    if (!hospital) {
      return res.status(404).json({ message: "Hospital not found." });
    }
    if (hospital.isInternal) {
      return res.status(400).json({
        message:
          "Internal CareSync beds are managed through Bed Management rather than external availability.",
      });
    }
    if (!hospital.isActive) {
      return res.status(400).json({
        message: "Cannot update bed availability for an inactive hospital.",
      });
    }

    const role = req.session.user.role;
    const defaultSource =
      role === "staff" ? "Manual Staff Update" : "Manual Admin Update";
    const available = total - occupied;

    let savedRecord;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        savedRecord = await HospitalBedAvailability.findOneAndUpdate(
          { hospitalId: id, category },
          {
            $set: {
              totalBeds: total,
              occupiedBeds: occupied,
              availableBeds: available,
              lastUpdatedAt: new Date(),
              verificationStatus: [
                "Verified",
                "Pending Verification",
                "Stale",
              ].includes(verificationStatus)
                ? verificationStatus
                : "Verified",
              dataSource: dataSource || defaultSource,
              isReportedOnly: true,
              updatedBy: {
                id: req.session.user.id,
                name: formatActor(req),
                role,
              },
              notes: notes.trim(),
            },
          },
          { upsert: true, new: true, runValidators: true, session }
        );
      });
    } finally {
      await session.endSession();
    }

    await logActivity({
      action: "UPDATE",
      module: "Bed Availability",
      description: `Updated ${hospital.name} (${category}): ${available}/${total} reported available`,
      recordId: savedRecord._id.toString(),
      performedBy: formatActor(req),
    });

    res.json({
      ...savedRecord.toObject(),
      isStale: computeStaleStatus(savedRecord),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/hospitals/availability/smart-search (patient, doctor, staff, admin)
exports.smartBedSearch = async (req, res) => {
  try {
    const internalHospital = await ensureInternalHospital();
    const {
      category = "General Ward",
      location = "",
      maxDistanceKm = "",
      minBeds = "1",
      onlyVerified = "false",
      searchAlternatives = "false",
    } = req.query;

    const requestedCategory =
      category === "All" || BED_CATEGORIES.includes(category)
        ? category
        : "General Ward";

    const internalCategories = await buildInternalBedSummary();
    const matchingInternal =
      requestedCategory === "All"
        ? internalCategories
        : internalCategories.filter((c) => c.category === requestedCategory);

    const internalAvailableCount = matchingInternal.reduce(
      (sum, item) => sum + item.availableBeds,
      0
    );
    const internalAvailable = internalAvailableCount > 0;

    // Step 1 & 2: If internal bed is available and user did not force alternative search,
    // return internal availability guidance cleanly.
    const shouldSearchExternal =
      !internalAvailable || searchAlternatives === "true";

    let alternatives = [];

    if (shouldSearchExternal) {
      const minAvailable = Math.max(1, Number(minBeds) || 1);
      const availQuery = {
        availableBeds: { $gte: minAvailable },
      };
      if (requestedCategory !== "All") {
        availQuery.category = requestedCategory;
      }

      const availabilityRows = await HospitalBedAvailability.find(
        availQuery
      ).populate("hospitalId");

      const locationFilter = location.trim().toLowerCase();
      const maxDist =
        maxDistanceKm !== "" && !Number.isNaN(Number(maxDistanceKm))
          ? Number(maxDistanceKm)
          : null;
      const requireVerified = onlyVerified === "true";

      alternatives = availabilityRows
        .filter((row) => {
          const hospital = row.hospitalId;
          if (!hospital || !hospital.isActive || hospital.isInternal) {
            return false;
          }
          if (row.availableBeds <= 0) {
            return false;
          }

          if (locationFilter) {
            const haystack = `${hospital.location} ${hospital.address} ${hospital.name}`.toLowerCase();
            if (!haystack.includes(locationFilter)) {
              return false;
            }
          }

          const isStale = computeStaleStatus(row);
          const effectiveVerification = isStale
            ? "Stale"
            : row.verificationStatus;
          if (requireVerified && effectiveVerification !== "Verified") {
            return false;
          }

          const distance = calculateDistanceKm(
            internalHospital.coordinates,
            hospital
          );
          if (maxDist !== null && distance !== null && distance > maxDist) {
            return false;
          }
          if (maxDist !== null && distance === null) {
            return false;
          }

          return true;
        })
        .map((row) => {
          const hospital = row.hospitalId;
          const isStale = computeStaleStatus(row);
          const distanceKm = calculateDistanceKm(
            internalHospital.coordinates,
            hospital
          );

          return {
            availabilityId: row._id,
            hospitalId: hospital._id,
            hospitalCode: hospital.hospitalCode,
            hospitalName: hospital.name,
            address: hospital.address,
            location: hospital.location,
            contactNumber: hospital.contactNumber,
            contactEmail: hospital.contactEmail,
            departments: hospital.departments,
            distanceKm,
            category: row.category,
            totalBeds: row.totalBeds,
            occupiedBeds: row.occupiedBeds,
            reportedAvailableBeds: row.availableBeds,
            lastUpdatedAt: row.lastUpdatedAt,
            verificationStatus: row.verificationStatus,
            effectiveVerificationStatus: isStale
              ? "Stale"
              : row.verificationStatus,
            isStale,
            dataSource: row.dataSource,
            isReportedOnly: true,
            availabilityDisclaimer:
              "Reported availability only — confirmation with destination hospital is required before admission.",
          };
        })
        .sort((a, b) => {
          if (a.distanceKm !== null && b.distanceKm !== null) {
            if (a.distanceKm !== b.distanceKm) {
              return a.distanceKm - b.distanceKm;
            }
          } else if (a.distanceKm !== null) {
            return -1;
          } else if (b.distanceKm !== null) {
            return 1;
          }
          return b.reportedAvailableBeds - a.reportedAvailableBeds;
        });
    }

    res.json({
      requestedCategory,
      internalHospital: {
        _id: internalHospital._id,
        name: internalHospital.name,
        hospitalCode: internalHospital.hospitalCode,
        location: internalHospital.location,
        address: internalHospital.address,
        contactNumber: internalHospital.contactNumber,
      },
      internalAvailable,
      internalAvailableCount,
      internalSummary: internalCategories,
      workflowGuidance: internalAvailable
        ? "CareSync Main Hospital currently has available beds in the requested category. Continue with the internal admission workflow."
        : "No suitable internal bed is currently available at CareSync Main Hospital. Review verified alternative partner hospitals below.",
      alternativeCount: alternatives.length,
      alternatives,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
