import test from "node:test";
import assert from "node:assert/strict";
import { service } from "./service.js";
import { explain } from "../worker/provider.js";
test("isolated workerd + D1 authentication, pairing, replay, pagination, revocation, erasure", async (t) => {
  const { keys, db, post, stop } = await service();
  t.after(stop);
  const status = async (code, ...a) =>
    assert.equal((await post(...a)).status, code, a[0]);
  const get = async (...a) => {
    const r = await post(...a);
    assert.equal(r.status, 200, a[0]);
    assert.match(r.headers.get("cache-control"), /no-store/);
    return r.json();
  };
  const yes = { consent: true };
  await status(401, "pull", "");
  await status(401, "login", "f".repeat(64), yes);
  await status(400, "pull", keys[0], null);
  await status(415, "pull", keys[0], {}, { "Content-Type": "text/plain" });
  await status(413, "pull", keys[0], { huge: "x".repeat(65537) });
  await status(403, "login", keys[0], {});
  await status(403, "login", keys[0], yes, {
    Origin: "https://invalid.example",
  });
  const [{ key: a }, { key: b }] = await Promise.all(
    keys.map((k) => get("login", k, yes)),
  );
  await status(403, "pair", a, { consent: false });
  const options = {
    ...yes,
    metrics: ["steps", "heart"],
    source: "watch",
    zone: "Asia/Shanghai",
  };
  const pair = async () => {
    const r = await get("pair", a, options);
    assert(!r.key);
    return get("exchange", null, { code: r.code });
  };
  const { key: d } = await pair();
  await status(403, "pull", d);
  await status(403, "ingest", a);
  const sample = {
    metric: "steps",
    value: 100,
    unit: "steps",
    source: "watch",
    at: "2026-01-02T00:00:00+08:00",
    date: "2026-01-01",
  };
  const send = (...samples) => get("ingest", d, { samples });
  await status(422, "ingest", d, {
    samples: [sample, { ...sample, value: null }],
  });
  assert.equal((await get("pull", a)).records.length, 0);
  assert.equal((await send(sample, sample)).changed, 1);
  assert.equal((await send(sample)).changed, 0);
  const first = await get("pull", a);
  assert.equal(first.records[0].day, sample.date);
  assert.equal((await get("pull", b)).records.length, 0);
  assert.equal(
    (await send({ ...sample, value: 110, at: "2026-01-02T01:00:00+08:00" }))
      .changed,
    1,
  );
  assert.equal((await send(sample)).changed, 0);
  assert.equal(
    (await get("pull", a, { cursor: first.cursor })).records[0].v,
    110,
  );
  for (let h = 0; h < 4; h++)
    await send(
      ...Array.from({ length: 55 }, (_, i) => ({
        metric: "heart",
        at: new Date(Date.UTC(2026, 0, 1, h, i)).toISOString(),
        source: "watch",
        value: 70,
        unit: "bpm",
      })),
    );
  const page = await get("pull", a);
  assert.equal(page.more, true);
  assert.equal(
    (await get("pull", a, { cursor: page.cursor })).records.length,
    21,
  );
  for (let i = 0; i < 3; i++) assert.equal((await get("ai", a)).mode, "local");
  await status(429, "ai", a);
  await get("revoke", a);
  await status(401, "ingest", d, { samples: [sample] });
  const { key: d2 } = await pair();
  await db.exec("UPDATE auth SET expiry=0 WHERE role='device'");
  await status(401, "ingest", d2, { samples: [sample] });
  await get("erase", a, { erase: true });
  await status(401, "pull", a);
  assert.equal(
    (await get("pull", (await get("login", keys[0], yes)).key)).records.length,
    0,
  );
  await get("logout", b);
  await status(401, "pull", b);
});
test("AI fails closed on quota, unsupported provider, hallucination, timeout", async () => {
  const env = {
    FREE_ONLY: "verified",
    FREE_PROVIDER: "groq",
    GROQ_KEY: "fake",
  };
  const body = {
    provider: "groq",
    consent: true,
    direction: "higher",
    coverage: "enough",
  };
  const check = (fn) => explain(env, body, fn, 20);
  assert.equal(
    (await check(() => new Response("", { status: 429 }))).reason,
    "quota",
  );
  assert.equal((await check(() => new Promise(() => {}))).mode, "local");
  assert.equal(
    (
      await check(() =>
        Response.json({ choices: [{ message: { content: "123" } }] }),
      )
    ).reason,
    "invalid",
  );
  assert.equal(
    (
      await check(() =>
        Response.json({ choices: [{ message: { content: "CHANGE" } }] }),
      )
    ).tag,
    "CHANGE",
  );
  assert.equal(
    (await explain(env, { ...body, provider: "cloudflare" })).reason,
    "disabled",
  );
});
