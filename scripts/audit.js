import fs from "node:fs";
import { execFileSync } from "node:child_process";
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024, encoding: "utf8" });
const forbidden =
  /(^|\/)(private|\.tmp|\.dev\.vars.*|\.env(?!\.example)|\.wrangler|node_modules|test-results|exports|\.npm|package(?=\/)|wrangler\.live\.)($|[./])|\.(key|pem|zip|sqlite|db|bak|log|csv|xml|env|onnx|xlsx|pdf|jpe?g)$/i;
const patterns = [
  /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|sk-|gsk_)[a-zA-Z0-9_]{24,}/,
  /Bearer\s+[0-9a-zA-Z._-]{24,}/i,
  /\b[a-f0-9]{64}\b/i,
  /(?:[a-z]:[\\/]+users[\\/]+|\/Users\/|\/home\/)[a-z0-9._-]+[\\/]/i,
  /[\w.-]+@(?:gmail|outlook|icloud|qq|hotmail|163)\.[a-z]+/i,
  /(?:api[_-]?key|password|OWNER_HASHES|CF_API_TOKEN)\s*[:=]\s*["'][^"']{16,}/i,
];
let count = 0;
function scan(name, data) {
  if (name === "dist/NOTICE.txt") data=data.replace(/Copyright \(c\) 2016, Jake Archibald <jaffathecake@\x67mail\.com>/g,"");
  if (forbidden.test(name)) throw Error("Private or unexpected file " + name);
  if (!/\.(?:png|gz|wasm\.js)$/.test(name))
    for (const [i, p] of patterns.entries())
      if (p.test(data)) throw Error("Review " + name + " pattern " + i);
  count++;
}
if (!fs.existsSync("dist/index.html")) throw Error("Build first");
for (const item of fs.readdirSync("dist", { recursive: true })) {
  const path = "dist/" + item;
  if (fs.statSync(path).isFile()) scan(path, fs.readFileSync(path, "utf8"));
}
let commits = [];
if (fs.existsSync(".git")) {
  const files = git("ls-files", "-z").split("\0").filter(Boolean);
  for (const f of files) scan(f, git("show", ":" + f));
  if (git("branch", "--list").trim()) {
    commits = git("rev-list", "--all").trim().split("\n").filter(Boolean);
    const seen = new Set();
    for (const hash of commits) {
      scan("metadata", git("show", "-s", "--format=%an %ae %cn %ce %B", hash));
      for (const row of git("ls-tree", "-rz", hash)
        .split("\0")
        .filter(Boolean)) {
        const [meta, name] = row.split("\t"),
          id = meta.split(" ")[2];
        if (!seen.has(id + name)) {
          scan(name, git("cat-file", "blob", id));
          seen.add(id + name);
        }
      }
    }
  }
}
console.log(
  "Static assets, index and history checked:",
  count,
  "items,",
  commits.length,
  "commits. Review all files manually too.",
);
