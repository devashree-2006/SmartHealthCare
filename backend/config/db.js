const mongoose = require("mongoose");

const getDbName = () => {
  const configured = process.env.MONGO_DB_NAME?.trim();
  return configured || "caresync";
};

const connectDB = async () => {
  const expectedDbName = getDbName();

  try {
    const connection = await mongoose.connect(process.env.MONGO_URI, {
      dbName: expectedDbName,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 20000,
    });

    const actualDbName = connection.connection.name;
    if (actualDbName !== expectedDbName) {
      throw new Error(
        `Database isolation check failed: expected "${expectedDbName}", got "${actualDbName}".`
      );
    }

    console.log(
      `MongoDB Connected: ${connection.connection.host} | Database: ${actualDbName}`
    );

    return connection;
  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
module.exports.getDbName = getDbName;
