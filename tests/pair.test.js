import test from "node:test";
import assert from "node:assert/strict";
import { service } from "./service.js";
import handler from "../worker/index.js";
import { dailySteps } from "../worker/apple.js";
import { createHash } from "node:crypto";
test("atomic single use, scope, step-only file, expiry, re-pair, cancel and deletion", async (t) => {
  const { keys, post, db, stop, url } = await service();
  t.after(stop);
  const { key: user } = await (
    await post("login", keys[0], { consent: true })
  ).json();
  const grant = {
    consent: true,
    zone: "Asia/Shanghai",
    metrics: ["steps"],
    source: "watch",
  };
  const generate = async () => {
    const r = await post("pair", user, grant);
    assert.equal(r.status, 200);
    return (await r.json()).code;
  };
  assert.equal(
    (await post("pair", user, { ...grant, metrics: [] })).status,
    422,
  );
  const code = await generate();
  const results = await Promise.all([
    post("exchange", null, { code }),
    post("exchange", null, { code }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
  const device = await results.find((r) => r.ok).json();
  assert.deepEqual(device.metrics, ["steps"]);
  const send = (key, v) =>
    fetch(url + "/steps", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: v,
    });
  assert.equal((await send(device.key, "4231")).status, 200);
  assert.equal((await send(device.key, "0").then((r) => r.json())).ok, false);
  assert.equal((await post("pull", device.key)).status, 403);
  assert.equal((await post("revoke", device.key)).status, 403);
  assert.equal(
    (
      await post("ingest", device.key, {
        samples: [
          {
            metric: "weight",
            value: 70,
            unit: "kg",
            source: "scale",
            at: "2026-02-01T09:00:00+08:00",
          },
        ],
      })
    ).status,
    403,
  );
  const view = await (await post("pull", user)).json();
  assert.equal(view.records.length, 1);
  assert.equal(view.recent.n, 1);
  assert.equal(view.records[0].v, 4231);
  const old = await generate();
  await db.exec("UPDATE pairing SET expiry=1");
  assert.equal((await post("exchange", null, { code: old })).status, 401);
  const pending = await generate();
  const latest = await generate();
  assert.equal((await post("exchange", null, { code: pending })).status, 401);
  const replacement = await (
    await post("exchange", null, { code: latest })
  ).json();
  assert.equal((await send(device.key, "4000")).status, 401);
  assert.equal((await send(replacement.key, "5000")).status, 200);
  const pending2 = await generate();
  await post("revoke", user);
  assert.equal((await post("exchange", null, { code: pending2 })).status, 401);
  assert.equal((await send(replacement.key, "5000")).status, 401);
  assert.equal((await (await post("pull", user)).json()).records[0].v, 5000);
  const pending3 = await generate();
  await post("erase", user, { erase: true });
  assert.equal((await post("exchange", null, { code: pending3 })).status, 401);
  assert.equal(
    dailySteps("100", grant, Date.parse("2026-01-01T19:30:00Z")).date,
    "2026-01-02",
  );
});
test("iOS steps template checks credential, writes one daily aggregate and recovers after revoke", async (t) => {
  const { keys, post, stop } = await service();
  t.after(stop);
  const user = (await (await post("login", keys[0], { consent: true })).json())
    .key;
  const grant = {
    consent: true,
    zone: "Asia/Shanghai",
    source: "health",
    metrics: ["steps"],
  };
  assert.equal(
    (await post("pair", user, { ...grant, metrics: ["steps", "heart"] }))
      .status,
    422,
  );
  const exchange = async () => {
    const { code } = await (await post("pair", user, grant)).json();
    const { key } = await (await post("exchange", null, { code })).json();
    assert.equal((await post("exchange", null, { code })).status, 401);
    return key;
  };
  const device = await exchange();
  const check = (key) => post("status", key, { state: "check" });
  assert.deepEqual(await (await check(device)).json(), { ready: "yes" });
  const push = (key, steps) => post("steps", key, { steps });
  assert.equal((await push(device, "0").then((r) => r.json())).ok, false);
  assert.equal((await push(device, ["120"])).status, 422);
  for (const value of ["5301", "5301", "5623"])
    assert.equal((await push(device, value)).status, 200);
  assert.equal((await post("pull", device)).status, 403);
  await post("revoke", user);
  assert.equal((await check(device)).status, 401);
  assert.equal((await push(device, "6000")).status, 401);
  assert.equal((await check(await exchange())).status, 200);
  const { records } = await (await post("pull", user)).json();
  assert.equal(records.length, 1);
  assert.equal(records[0].v, 5623);
  assert.equal(records[0].source, "health");
});
test("isolated HTTPS login codes, secure cookies, foreign origin, logout", async (t) => {
  const { db, keys, stop } = await service();
  t.after(stop);
  const origin = "https://test.example";
  const env = {
    DB: db,
    OWNER_HASHES: JSON.stringify({
      test: createHash("sha256").update(keys[0]).digest("hex"),
    }),
  };
  const run = (route, body, headers = {}) =>
    handler.fetch(
      new Request(origin + "/" + route, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          ...headers,
        },
        body: JSON.stringify(body),
      }),
      env,
    );
  const login = await handler.fetch(
    new Request(origin + "/login-code", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + keys[0],
      },
      body: JSON.stringify({ consent: true }),
    }),
    env,
  );
  const { code } = await login.json();
  assert(code);
  assert.equal((await run("exchange", { code })).status, 401);
  const r = await run("redeem", { consent: true, code });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).key, undefined);
  assert.equal((await run("redeem", { consent: true, code })).status, 401);
  const cookie = r.headers.get("set-cookie");
  for (const v of [
    "__Host-th=",
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
    "Max-Age=86400",
  ])
    assert(cookie.includes(v));
  const Cookie = cookie.split(";")[0];
  assert.equal((await run("pull", {}, { Cookie })).status, 200);
  assert.equal(
    (await run("pull", {}, { Cookie, Origin: "https://foreign.example" }))
      .status,
    403,
  );
  await run("logout", {}, { Cookie });
  assert.equal((await run("pull", {}, { Cookie })).status, 401);
});
