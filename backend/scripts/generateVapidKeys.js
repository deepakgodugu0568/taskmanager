const fs = require("fs");
const path = require("path");
const webPush = require("web-push");

const envPath = path.join(__dirname, "..", ".env");
const envContents = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";

if (/^VAPID_(PUBLIC|PRIVATE)_KEY=/m.test(envContents)) {
  console.error("VAPID keys already exist in backend/.env. Remove both keys before generating a replacement pair.");
  process.exitCode = 1;
} else {
  const { publicKey, privateKey } = webPush.generateVAPIDKeys();
  const separator = envContents && !envContents.endsWith("\n") ? "\n" : "";
  fs.appendFileSync(
    envPath,
    `${separator}VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\n`,
    "utf8"
  );
  console.log("Generated VAPID keys in backend/.env. Keep the private key secret.");
}
