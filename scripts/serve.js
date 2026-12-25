import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const base = "/TodayHealth-AI/";
const root = path.resolve("dist");
if (!fs.existsSync("dist/index.html")) throw Error("Run npm run build first");
const types = {
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".css": "text/css",
  ".html": "text/html",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain",
  ".gz": "application/gzip",
};
http
  .createServer((req, res) => {
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405);
      res.end();
      return;
    }
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/") {
      res.writeHead(302, { Location: base });
      res.end();
      return;
    }
    const file = path.resolve(
      root,
      url.pathname.slice(base.length) || "index.html",
    );
    if (
      !url.pathname.startsWith(base) ||
      !file.startsWith(root + path.sep) ||
      !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(4173, "127.0.0.1", () => console.log("http://127.0.0.1:4173" + base));
