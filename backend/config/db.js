const mongoose = require("mongoose");
const dns = require("dns");
let connectionPromise;

const dnsServers = process.env.DNS_SERVERS;
if (dnsServers) {
  dns.setServers(dnsServers.split(",").map((server) => server.trim()).filter(Boolean));
}

async function connectDatabase() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing. Add it to backend/.env locally or to the Vercel project environment.");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 })
      .then(() => {
        console.log("MongoDB connected successfully.");
        connectionPromise = null;
        return mongoose.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        console.error("MongoDB connection failed:", error.message);
        throw error;
      });
  }

  return connectionPromise;
}

async function disconnectDatabase() {
  connectionPromise = null;
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase };
