import { normalize } from "../src/metrics.js";
import { explain } from "./provider.js";
const hash = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
const token = () =>
  crypto.randomUUID().replaceAll("-", "") +
  crypto.randomUUID().replaceAll("-", "");
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin"),
      url = new URL(req.url),
      path = url.pathname,
      now = Date.now();
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "Strict-Transport-Security": "max-age=31536000",
      Vary: "Origin",
    };
    function reply(obj, status = 200) {
      return Response.json(obj, { status, headers });
    }
    const fail = (status) => reply({ error: status }, status);
    if (
      (url.protocol !== "https:" &&
        !["localhost", "127.0.0.1"].includes(url.hostname)) ||
      (origin && origin !== env.ORIGIN) ||
      url.search
    )
      return fail(403);
    if (origin)
      Object.assign(headers, {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      });
    if (req.method === "OPTIONS") return reply({});
    if (req.method !== "POST") return fail(405);
    const bearer = req.headers
      .get("Authorization")
      ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!bearer) return fail(401);
    if (req.headers.get("Content-Type")?.split(";")[0] !== "application/json")
      return fail(415);
    const sql = (s, ...args) => env.DB.prepare(s).bind(...args);
    const limit = async (id, seconds, n) => {
      const span = seconds * 1000,
        b = Math.floor(now / span);
      const row = await sql(
        "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET amount=amount+1 WHERE amount<? RETURNING amount",
        id + ":" + b,
        (b + 1) * span,
        n,
      ).first();
      return !!row;
    };
    try {
      if (
        !(await limit(
          (path === "/login" ? "login" : "ip") +
            (await hash(req.headers.get("CF-Connecting-IP") || "local")).slice(
              0,
              20,
            ),
          60,
          path === "/login" ? 30 : 120,
        ))
      )
        return fail(429);
      if (Number(req.headers.get("Content-Length")) > 65536) return fail(413);
      const reader = req.body?.getReader();
      let bytes = 0,
        raw = "",
        decoder = new TextDecoder();
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((bytes += value.length) > 65536) {
          await reader.cancel();
          return fail(413);
        }
        raw += decoder.decode(value, { stream: true });
      }
      let data;
      try {
        data = JSON.parse(raw + decoder.decode());
        if (!data || Array.isArray(data) || typeof data !== "object")
          throw Error();
      } catch {
        return fail(400);
      }
      const digest = await hash(bearer);
      let owner;
      async function issue(role, days, replace = false) {
        const key = token(),
          expiry = now + days * 86400000;
        const statements = [
          sql(
            "INSERT INTO auth VALUES(?,?,?,?)",
            await hash(key),
            owner,
            role,
            expiry,
          ),
        ];
        if (replace)
          statements.unshift(
            sql("DELETE FROM auth WHERE owner=? AND role=?", owner, role),
          );
        await env.DB.batch(statements);
        return reply({ key, expiry, scope: (await hash(owner)).slice(0, 24) });
      }
      if (path === "/login") {
        if (data.consent !== true) return fail(403);
        const accounts = JSON.parse(env.OWNER_HASHES || "{}");
        owner = Object.keys(accounts).find((id) => accounts[id] === digest);
        if (!owner) return fail(401);
        await env.DB.batch([
          sql("DELETE FROM auth WHERE expiry<=?", now),
          sql("DELETE FROM limits WHERE expires<=?", now),
          sql(
            "DELETE FROM log WHERE owner=? AND time<?",
            owner,
            now - 30 * 86400000,
          ),
        ]);
        return await issue("user", 1);
      }
      const auth = await sql(
        "SELECT owner,role FROM auth WHERE digest=? AND expiry>?",
        digest,
        now,
      ).first();
      if (!auth) return fail(401);
      owner = auth.owner;
      if (auth.role !== (path === "/ingest" ? "device" : "user"))
        return fail(403);
      const log = (event, n) =>
        sql(
          "INSERT INTO log(owner,time,event,n) VALUES(?,?,?,?)",
          owner,
          now,
          event,
          n,
        );
      switch (path) {
        case "/pair":
          if (data.consent !== true) return fail(403);
          return await issue("device", 90, true);
        case "/revoke":
          await sql(
            "DELETE FROM auth WHERE owner=? AND role='device'",
            owner,
          ).run();
          break;
        case "/logout":
          await sql("DELETE FROM auth WHERE digest=?", digest).run();
          break;
        case "/erase":
          if (data.erase !== true) return fail(400);
          await env.DB.batch(
            ["auth", "samples", "log"].map((t) =>
              sql("DELETE FROM " + t + " WHERE owner=?", owner),
            ),
          );
          break;
        case "/ingest": {
          if (
            !Array.isArray(data.samples) ||
            !data.samples.length ||
            data.samples.length > 60
          )
            return fail(400);
          let rows;
          try {
            rows = data.samples.map(normalize);
          } catch {
            await log("invalid", 0).run();
            return fail(422);
          }
          // REPLACE allocates a new monotonic sequence only for a changed non-stale row.
          const queries = rows.map((r) => {
            const body = JSON.stringify(r);
            return sql(
              "INSERT OR REPLACE INTO samples(owner,identity,stamp,body) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM samples WHERE owner=? AND identity=? AND (stamp>? OR (stamp=? AND body=?)))",
              owner,
              r.id,
              r.ts,
              body,
              owner,
              r.id,
              r.ts,
              r.ts,
              body,
            );
          });
          const out = await env.DB.batch([
            ...queries,
            log("received", rows.length),
          ]);
          return reply({
            ok: true,
            received: rows.length,
            changed: out.slice(0, -1).filter((x) => x.meta.changes > 0).length,
          });
        }
        case "/pull": {
          const c = data.cursor ?? 0;
          if (!Number.isSafeInteger(c) || c < 0) return fail(400);
          const [page, logs, device] = await env.DB.batch([
            sql(
              "SELECT seq,body FROM samples WHERE owner=? AND seq>? ORDER BY seq LIMIT 201",
              owner,
              c,
            ),
            sql(
              "SELECT time,event,n FROM log WHERE owner=? ORDER BY id DESC LIMIT 20",
              owner,
            ),
            sql(
              "SELECT expiry FROM auth WHERE owner=? AND role='device' AND expiry>?",
              owner,
              now,
            ),
          ]);
          const rows = page.results.slice(0, 200);
          return reply({
            cursor: rows.at(-1)?.seq ?? c,
            more: page.results.length > 200,
            records: rows.map((r) => JSON.parse(r.body)),
            logs: logs.results,
            expiry: device.results[0]?.expiry,
          });
        }
        case "/ai": {
          if (
            !(await limit("ai" + owner, 60, 3)) ||
            !(await limit("daily" + owner, 86400, 12))
          )
            return fail(429);
          const result = await explain(env, data);
          await log("ai-" + result.mode, 1).run();
          return reply(result);
        }
        default:
          return fail(404);
      }
      return reply({ ok: true });
    } catch {
      return fail(503);
    }
  },
};
