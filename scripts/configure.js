import fs from "node:fs";
import { randomBytes, createHash } from "node:crypto";
const [mode, dbid, origin] = process.argv.slice(2);
if (!["local", "live"].includes(mode)) throw Error("Expected local or live");
const cfg = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
const local = mode === "local";
if (!local) {
  if (
    !/^[a-f0-9-]{36}$/.test(dbid) ||
    !origin.startsWith("https://") ||
    origin !== new URL(origin).origin
  )
    throw Error("Supply a database UUID and HTTPS origin");
  cfg.d1_databases[0].database_id = dbid;
  cfg.vars.ORIGIN = origin;
  cfg.assets = { directory: "./.tmp/isolated" };
  fs.writeFileSync("wrangler.live.jsonc", JSON.stringify(cfg, null, 2), {
    flag: "wx",
  });
}
const key = randomBytes(32).toString("hex");
const secret = JSON.stringify({
  [randomBytes(16).toString("hex")]: createHash("sha256")
    .update(key)
    .digest("hex"),
});
fs.mkdirSync("private", { recursive: true, mode: 0o700 });
fs.writeFileSync("private/" + mode + ".key", key, { flag: "wx", mode: 0o600 });
if (local)
  fs.writeFileSync(".dev.vars", "OWNER_HASHES='" + secret + "'\n", {
    flag: "wx",
    mode: 0o600,
  });
else
  fs.writeFileSync("private/owners.local", secret, { flag: "wx", mode: 0o600 });
console.log("Saved private configuration. Do not commit or share private/.");
