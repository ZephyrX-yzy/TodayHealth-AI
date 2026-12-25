import test from "node:test";
import assert from "node:assert/strict";
import { service } from "./service.js";
import { publicQuestion, trend } from "../src/chat.js";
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
test("Workers AI multi-turn, consent, minimal trends and safe fallback", async () => {
  const body = {
    provider: "cloudflare",
    question: "怎样保持运动习惯？",
    consent: false,
  };
  let sent;
  const run = async (data, fn, timeout = 100) =>
    explain(
      {
        FREE_ONLY: "verified",
        FREE_PROVIDER: "cloudflare",
        AI: {
          run:
            fn ||
            (async (model, options) => {
              sent = { model, ...options };
              return {
                choices: [{ message: { content: "可以尝试每天饭后散步。" } }],
              };
            }),
        },
      },
      data,
      timeout,
    );
  assert.equal((await run(body)).answer, "可以尝试每天饭后散步。");
  assert.equal(sent.messages.length, 2);
  assert.match(sent.model, /gpt-oss-20b/);
  const item = trend({
    k: "steps",
    now: { n: 7, count: 6, avg: 5432 },
    base: { n: 30 },
    delta: 1234,
    adequate: true,
  });
  const summary = [{ ...item, raw: "secret" }];
  assert.equal((await run({ ...body, summary })).mode, "local");
  const history = [{ question: body.question, answer: "每天散步。" }];
  const turn = {
    ...body,
    question: "为什么呢？",
    consent: true,
    summary,
    history,
  };
  assert.equal((await run(turn)).mode, "cloudflare");
  assert.equal(sent.messages.length, 4);
  assert.equal(sent.messages[2].content, history[0].answer);
  assert.match(sent.messages[0].content, /Steps.*higher/);
  assert.doesNotMatch(JSON.stringify(sent), /5432|1234|secret|enough/);
  assert.equal(
    (await run({ ...turn, history: Array(4).fill(history[0]) })).reason,
    "input",
  );
  for (const question of [
    "我叫小明",
    "今天走了5432步",
    "a".repeat(64),
    "ＡＢＣＤ-ＢＣＤＥ-ＡＢＣＤ-ＡＢＣＤ-ＡＢＣＤ",
    "me@example.org",
  ]) {
    assert.equal(publicQuestion(question), "");
    assert.equal((await run({ ...body, question })).mode, "local");
  }
  assert.ok(publicQuestion("我的 HRV 相比过去 30 天变化了多少？"));
  assert.equal(
    (
      await run(body, async () => {
        throw Error("429");
      })
    ).reason,
    "quota",
  );
  assert.equal(
    (await run(body, () => new Promise(() => {}), 10)).reason,
    "timeout",
  );
  for (const response of [
    "昨天走了123步",
    "你患有肺炎",
    "本周步数比前期提升，已达足够健康水平。",
    "运动量达标。",
    "You have reached your goal.",
    "请服用此药",
    "CHANGE",
    "<think>",
  ]) {
    assert.equal(
      (await run(body, async () => ({ response }))).reason,
      "invalid",
    );
  }
  assert.equal((await explain({}, body)).reason, "disabled");
});
