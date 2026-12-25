import fs from "node:fs";
const dir = ".tmp/isolated";
fs.mkdirSync(dir, { recursive: true });
const dst = dir + "/TodayHealth-AI";
fs.mkdirSync(dst, { recursive: true });
const items = fs
  .readdirSync("dist", { recursive: true })
  .filter((f) => fs.statSync("dist/" + f).isFile());
for (const f of fs.readdirSync(dst, { recursive: true })) {
  if (!items.includes(f) && fs.statSync(dst + "/" + f).isFile())
    fs.unlinkSync(dst + "/" + f);
}
fs.cpSync("dist", dst, { recursive: true });
fs.writeFileSync(
  dir + "/_headers",
  `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Cross-Origin-Opener-Policy: same-origin
  Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; form-action 'none'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; base-uri 'none'; object-src 'none'
/TodayHealth-AI/sw.js
  Cache-Control: no-cache
`,
);
fs.writeFileSync(dir + "/_redirects", "/ /TodayHealth-AI/ 302\n");
