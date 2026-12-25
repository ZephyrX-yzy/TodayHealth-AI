import { Miniflare } from "miniflare";
import { build } from "esbuild";
import { randomBytes, createHash } from "node:crypto";
import fs from "node:fs";
export async function service(origin = "http://127.0.0.1:4173") {
  const keys = [0, 1].map(() => randomBytes(32).toString("hex"));
  const hashes = Object.fromEntries(
    keys.map((s, i) => [
      "test-" + i,
      createHash("sha256").update(s).digest("hex"),
    ]),
  );
  const code = await build({
    entryPoints: ["worker/index.js"],
    bundle: true,
    format: "esm",
    write: false,
  });
  const mf = new Miniflare({
    host: "127.0.0.1",
    workers: [
      {
        config: {
          name: "test",
          manifest: {
            mainModule: "index.js",
            modules: {
              "index.js": { type: "esm", contents: code.outputFiles[0].text },
            },
          },
          compatibilityDate: "2026-04-01",
          env: {
            DB: { type: "d1", id: "testdb" },
            ORIGIN: { type: "text", value: origin },
            OWNER_HASHES: { type: "text", value: JSON.stringify(hashes) },
          },
        },
      },
    ],
  });
  try {
    const db = await mf.getD1Database("DB");
    for (const f of fs.readdirSync("migrations").sort())
      await db.exec(fs.readFileSync("migrations/" + f, "utf8").trim());
    const url = (await mf.ready).origin;
    const post = (p, k, data = {}, extra = {}) =>
      fetch(url + "/" + p, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + k,
          "Content-Type": "application/json",
          ...extra,
        },
        body: JSON.stringify(data),
      });
    return { keys, db, post, url, stop: () => mf.dispose() };
  } catch (e) {
    await mf.dispose();
    throw e;
  }
}
