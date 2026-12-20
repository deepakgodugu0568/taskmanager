const fs = require("fs");
const path = require("path");

const projectRoot = path.join(__dirname, "..");
const frontendDirectory = path.join(projectRoot, "frontend");
const publicDirectory = path.join(projectRoot, "public");

fs.cpSync(frontendDirectory, publicDirectory, { recursive: true });
console.log("Frontend assets copied to public/ for Vercel.");
