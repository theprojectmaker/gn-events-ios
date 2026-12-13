// Gives an email admin rights in GN Events: stores the SHA-256 of the lowercased email in
// server/admins.json (the repo is public, so the email itself is never written down).
// The server picks it up at its next deploy; the person then signs in with Apple in Settings.
//   node scripts/add-admin.mjs someone@example.com        add
//   node scripts/add-admin.mjs --remove someone@example.com
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "server", "admins.json");
const args = process.argv.slice(2);
const remove = args[0] === "--remove";
const email = (remove ? args[1] : args[0] || "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Give an email address.");
  process.exit(1);
}
const hash = crypto.createHash("sha256").update(email).digest("hex");
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const set = new Set(data.sha256);
if (remove) set.delete(hash);
else set.add(hash);
data.sha256 = [...set];
fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
console.log(remove ? "Removed." : "Added.", data.sha256.length, "admin email(s) on the list.");
