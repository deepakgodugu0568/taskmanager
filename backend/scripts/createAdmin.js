require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const bcrypt = require("bcryptjs");
const { connectDatabase, disconnectDatabase } = require("../config/db");
const User = require("../models/User");

async function createAdmin() {
  const name = process.env.ADMIN_NAME || "TaskFlow Admin";
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env.");
  }

  await connectDatabase();
  const normalizedEmail = email.toLowerCase().trim();
  const existingAdmin = await User.findOne({ email: normalizedEmail });

  if (existingAdmin) {
    console.log("The admin account already exists.");
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name,
    email: normalizedEmail,
    password: passwordHash,
    role: "Admin",
  });

  console.log(`Admin account created for ${normalizedEmail}.`);
}

createAdmin()
  .catch((error) => {
    console.error("Admin creation failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
