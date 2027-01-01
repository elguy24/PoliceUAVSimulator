// Makes the desktop license keys once:  node tools/license_keys.mjs <new private folder outside the repo>
// Writes LICENSE_SK and INSTALLER_TOKEN there (load each with: npx wrangler secret put NAME < file) and prints only the public key,
// which goes into LIC_PUB in desktop/app/main.js. Keep the folder: replacing LICENSE_SK means a new public key and a new Setup.exe.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
const dir = process.argv[2];
if (!dir) throw new Error("give a folder");
mkdirSync(dir, { recursive: true });
const k = generateKeyPairSync("ed25519"), put = (n, v) => writeFileSync(dir + "/" + n, v, { flag: "wx", mode: 0o600 });
put("LICENSE_SK", k.privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"));
put("INSTALLER_TOKEN", randomBytes(24).toString("base64url"));
console.log("public key:", k.publicKey.export({ format: "der", type: "spki" }).toString("base64"));
