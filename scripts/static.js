import fs from "node:fs";
import { createHash } from "node:crypto";
const bundled = [
  "lucide-vue-next",
  "vue",
  "@vue/runtime-core",
  "@vue/runtime-dom",
  "@vue/shared",
  "@vue/reactivity",
  "idb",
  "tesseract.js",
  "tesseract.js-core",
  "bmp-js",
  "idb-keyval",
  "is-url",
  "regenerator-runtime",
  "wasm-feature-detect",
  "zlibjs",
];
const notices = bundled.map((pkg) => {
  const dir = "node_modules/" + pkg + "/";
  const f = fs.readdirSync(dir).find((n) => /^license/i.test(n));
  return (
    pkg +
    "\n" +
    (f ? fs.readFileSync(dir + f, "utf8") : "See package for license")
  );
});
fs.writeFileSync(
  "dist/NOTICE.txt",
  fs.readFileSync("LICENSE.md", "utf8") + "\n" + notices.join("\n\n"),
);
const files = fs
  .readdirSync("dist", { recursive: true })
  .filter((f) => fs.statSync("dist/" + f).isFile() && f !== "sw.js")
  .map((f) => "./" + f.replaceAll("\\", "/"))
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(fs.readFileSync("dist/" + f));
const sw = fs
  .readFileSync("scripts/sw.js", "utf8")
  .replace("__VERSION__", hash.digest("hex").slice(0, 16))
  .replace("__LIST__", JSON.stringify(files));
fs.writeFileSync("dist/sw.js", sw);
