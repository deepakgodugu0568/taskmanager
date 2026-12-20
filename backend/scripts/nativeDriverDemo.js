require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const { MongoClient } = require("mongodb");
const dns = require("dns");

const dnsServers = process.env.DNS_SERVERS;
if (dnsServers) {
  dns.setServers(dnsServers.split(",").map((server) => server.trim()).filter(Boolean));
}

async function runNativeDriverDemo() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing. Add the MongoDB Atlas connection string to backend/.env.");
  }

  const client = new MongoClient(process.env.MONGO_URI);

  try {
    await client.connect();
    const database = client.db();
    const users = database.collection("users");
    const oneUser = await users.findOne({}, { projection: { name: 1, email: 1, role: 1 } });

    console.log("Native MongoDB driver connected successfully.");
    console.log(oneUser ? "One user found:" : "No users found yet.");
    if (oneUser) {
      console.log({
        name: oneUser.name,
        email: oneUser.email,
        role: oneUser.role,
      });
    }
  } finally {
    await client.close();
    console.log("Native MongoDB connection closed.");
  }
}

runNativeDriverDemo().catch((error) => {
  console.error("Native MongoDB demo failed:", error.message);
  process.exitCode = 1;
});
