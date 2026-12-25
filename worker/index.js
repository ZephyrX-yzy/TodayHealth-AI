import { authorize, dailySteps, cookie } from "./apple.js";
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
      (origin && origin !== url.origin && origin !== env.ORIGIN) ||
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
    const same = origin === url.origin && url.protocol === "https:";
    const browserKey = same
      ? req.headers
          .get("Cookie")
          ?.match(/(?:^|;\s*)__Host-th=([a-f0-9]{64})(?:;|$)/)?.[1]
      : null;
    const headerKey = req.headers
      .get("Authorization")
      ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const bearer = headerKey || browserKey;
    const exchange = ["/exchange", "/redeem"].includes(path);
    if (!bearer && !exchange) return fail(401);
    if (path === "/redeem" && !same) return fail(403);
    if (path === "/steps") {
      if (!headerKey || origin) return fail(403);
      if (Number(req.headers.get("Content-Length")) > 128) return fail(413);
    } else if (
      req.headers.get("Content-Type")?.split(";")[0] !== "application/json"
    )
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
          (exchange ? "exchange" : path === "/login" ? "login" : "ip") +
            (await hash(req.headers.get("CF-Connecting-IP") || "local")).slice(
              0,
              20,
            ),
          60,
          exchange ? 10 : path === "/login" ? 30 : 120,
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
        if ((bytes += value.length) > (path === "/steps" ? 128 : 65536)) {
          await reader.cancel();
          return fail(413);
        }
        raw += decoder.decode(value, { stream: true });
      }
      let data;
      try {
        data =
          path === "/steps" && !raw.trimStart().startsWith("{")
            ? { steps: raw.trim() }
            : JSON.parse(raw + decoder.decode());
        if (!data || Array.isArray(data) || typeof data !== "object")
          throw Error();
      } catch {
        return fail(400);
      }
      const digest = await hash(bearer || "");
      let owner;
      const scopeOf = async (owner) => (await hash(owner)).slice(0, 24);
      async function signedIn(key, expiry) {
        const scope = await scopeOf(owner);
        if (same) {
          headers["Set-Cookie"] = cookie(key);
          return reply({ scope, expiry });
        }
        return reply({ key, scope, expiry });
      }
      async function generate(kind, permissions = null) {
        const code = token().slice(0, 20).toUpperCase(),
          expiry = now + 300000;
        await env.DB.batch([
          sql("DELETE FROM pairing WHERE expiry<=?", now),
          sql(
            "INSERT OR REPLACE INTO pairing(digest,owner,kind,expiry,permissions) VALUES (?,?,?,?,?)",
            await hash(code),
            owner,
            kind,
            expiry,
            permissions,
          ),
        ]);
        return reply({ code: code.match(/.{4}/g).join("-"), expiry });
      }
      if (exchange) {
        const kind = path === "/exchange" ? "device" : "user";
        const code =
          typeof data.code === "string"
            ? data.code.replace(/[-\s]/g, "").toUpperCase()
            : "";
        if (!/^[A-F0-9]{20}$/.test(code)) return fail(401);
        if (kind === "user" && data.consent !== true) return fail(403);
        const id = await hash(code),
          key = token(),
          expiry = now + (kind === "device" ? 90 : 1) * 86400000;
        // Insert and consume inside one D1 transaction. A second concurrent request has no matching row.
        const stmts = [];
        if (kind === "device")
          stmts.push(
            sql(
              "DELETE FROM auth WHERE role='device' AND owner IN (SELECT owner FROM pairing WHERE digest=? AND kind='device' AND expiry>?)",
              id,
              now,
            ),
          );
        stmts.push(
          sql(
            "INSERT INTO auth(digest,owner,role,expiry,permissions,issued) SELECT ?,owner,kind,?,permissions,? FROM pairing WHERE digest=? AND kind=? AND expiry>? RETURNING owner,permissions",
            await hash(key),
            expiry,
            now,
            id,
            kind,
            now,
          ),
        );
        stmts.push(
          sql("DELETE FROM pairing WHERE digest=? AND kind=?", id, kind),
        );
        const results = await env.DB.batch(stmts);
        const row = results.at(-2).results[0];
        if (!row) return fail(401);
        owner = row.owner;
        if (kind === "device") {
          const scope = JSON.parse(row.permissions);
          if (data.stepsOnly === true && scope.metrics.includes("steps")) {
            scope.metrics = ["steps"];
            await sql(
              "UPDATE auth SET permissions=? WHERE digest=?",
              JSON.stringify(scope),
              await hash(key),
            ).run();
          }
          return reply({ key, expiry, ...scope });
        }
        return await signedIn(key, expiry);
      }
      if (["/login", "/login-code"].includes(path)) {
        if (data.consent !== true || !headerKey) return fail(403);
        if (
          origin &&
          ((!same && url.protocol === "https:") || path === "/login-code")
        )
          return fail(403);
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
        if (path === "/login-code") return await generate("user");
        const key = token(),
          expiry = now + 86400000;
        await sql(
          "INSERT INTO auth(digest,owner,role,expiry,issued) VALUES(?,?,'user',?,?)",
          await hash(key),
          owner,
          expiry,
          now,
        ).run();
        return await signedIn(key, expiry);
      }
      const auth = await sql(
        "SELECT owner,role,permissions,issued FROM auth WHERE digest=? AND expiry>?",
        digest,
        now,
      ).first();
      if (!auth) return fail(401);
      owner = auth.owner;
      if (
        auth.role !==
        (["/ingest", "/steps", "/status"].includes(path) ? "device" : "user")
      )
        return fail(403);
      const prefs = auth.permissions ? JSON.parse(auth.permissions) : null;
      const log = (event, n, metrics = []) =>
        sql(
          "INSERT INTO log(owner,time,event,n,metrics) VALUES(?,?,?,?,?)",
          owner,
          now,
          event,
          n,
          JSON.stringify(metrics),
        );
      switch (path) {
        case "/pair": {
          if (data.consent !== true) return fail(403);
          let permissions;
          try {
            permissions = authorize(data);
          } catch {
            return fail(422);
          }
          return await generate("device", permissions);
        }
        case "/revoke":
          await env.DB.batch([
            sql("DELETE FROM auth WHERE owner=? AND role='device'", owner),
            sql("DELETE FROM pairing WHERE owner=? AND kind='device'", owner),
          ]);
          break;
        case "/logout":
          await env.DB.batch([
            sql("DELETE FROM auth WHERE digest=?", digest),
            sql("DELETE FROM pairing WHERE owner=?", owner),
          ]);
          headers["Set-Cookie"] = cookie("");
          break;
        case "/erase":
          if (data.erase !== true) return fail(400);
          headers["Set-Cookie"] = cookie("");
          await env.DB.batch(
            ["auth", "samples", "log", "pairing"].map((t) =>
              sql("DELETE FROM " + t + " WHERE owner=?", owner),
            ),
          );
          break;
        case "/status": {
          if (data.state === "check") return reply({ ready: "yes" });
          if (!["empty", "denied", "failed"].includes(data.state))
            return fail(400);
          await log(data.state, 0).run();
          return reply({ ok: true });
        }
        case "/steps":
        case "/ingest": {
          if (path === "/steps") {
            if (!prefs?.metrics.includes("steps")) return fail(403);
            if (typeof data.steps !== "string") return fail(422);
            if (!data.steps || data.steps === "0") {
              await log("empty", 0).run();
              return reply({
                ok: false,
                message: "没有有效步数，未写入。请检查权限与数据来源。",
              });
            }
            try {
              data.samples = [dailySteps(data.steps, prefs, now)];
            } catch {
              await log("invalid", 0).run();
              return fail(422);
            }
          }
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
          if (
            prefs &&
            rows.some(
              (r) =>
                !prefs.metrics.includes(r.k) ||
                (["steps", "active", "rest", "exercise"].includes(r.k) &&
                  r.source !== prefs.source),
            )
          ) {
            await log("denied", 0).run();
            return fail(403);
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
            log("received", rows.length, [...new Set(rows.map((x) => x.k))]),
          ]);
          return reply({
            ok: true,
            received: rows.length,
            message: "已接收 " + rows.length + " 条记录",
            changed: out.slice(0, -1).filter((x) => x.meta.changes > 0).length,
          });
        }
        case "/pull": {
          const c = data.cursor ?? 0;
          if (!Number.isSafeInteger(c) || c < 0) return fail(400);
          const [page, logs, device, recent] = await env.DB.batch([
            sql(
              "SELECT seq,body FROM samples WHERE owner=? AND seq>? ORDER BY seq LIMIT 201",
              owner,
              c,
            ),
            sql(
              "SELECT time,event,n,metrics FROM log WHERE owner=? ORDER BY id DESC LIMIT 20",
              owner,
            ),
            sql(
              "SELECT expiry,issued,permissions FROM auth WHERE owner=? AND role='device' AND expiry>?",
              owner,
              now,
            ),
            sql(
              "SELECT time,event,n,metrics FROM log WHERE owner=? AND event='received' ORDER BY id DESC LIMIT 1",
              owner,
            ),
          ]);
          const rows = page.results.slice(0, 200);
          return reply({
            scope: await scopeOf(owner),
            issued: device.results[0]?.issued,
            permissions: JSON.parse(device.results[0]?.permissions || "null"),
            recent: recent.results[0],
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
