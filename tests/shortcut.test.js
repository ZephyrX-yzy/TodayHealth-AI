import { runShortcut } from "../shortcut/TodayHealth.js";
import test from "node:test";
import assert from "node:assert/strict";
test("shortcut reference actions: consent, source, two dates, duplicate samples, retry and bounded batches", async () => {
  const at = "2026-01-03T12:00:00+08:00";
  const rows = [],
    calls = [],
    batches = [];
  let saved,
    attempt = 0;
  const a = {
    readPrivateFile: () => saved,
    savePrivateFile: (r) => (saved = r),
    askForPairCode: () => "temporary",
    now: () => at,
    notify: (event, data) => ({ event, data }),
    wait: () => {},
    post: async (path, body, key) => {
      if (path === "/exchange")
        return {
          status: 200,
          data: {
            key: "synthetic",
            source: "watch",
            metrics: ["steps", "heart", "hrv", "weight", "sleep"],
            zone: "Asia/Shanghai",
          },
        };
      assert.equal(key, "synthetic");
      if (path === "/status") return { status: 200 };
      if (++attempt === 1) return { status: 503 };
      batches.push(body.samples.length);
      rows.push(...body.samples);
      return {
        status: 200,
        data: { received: body.samples.length, changed: body.samples.length },
      };
    },
    findHealthSamples: ({ type, day }) => {
      calls.push(type);
      const x = {
        source: "watch",
        at: day + "T01:00:00+08:00",
        value: 120,
        unit: "steps",
      };
      if (type === "Step Count")
        return [x, x, { ...x, source: "phone", value: 50 }];
      if (type === "Heart Rate")
        return Array.from({ length: 45 }, (_, i) => ({
          ...x,
          unit: "bpm",
          at: day + "T01:" + String(i).padStart(2, "0") + ":00+08:00",
        }));
      if (type.includes("SDNN")) return [{ ...x, unit: "s", value: 0.034 }];
      if (type === "Body Mass")
        return [{ ...x, source: "scale", unit: "lb", value: 120 }];
      if (type === "Sleep Analysis")
        return [
          { ...x, stage: "awake", end: day + "T02:00:00+08:00" },
          { ...x, stage: "deep", end: day + "T03:00:00+08:00" },
        ];
    },
  };
  const result = await runShortcut(a);
  assert.equal(result.data.received, 98);
  assert.deepEqual(batches, [40, 40, 18]);
  assert.equal(attempt, 4);
  assert.equal(rows.find((x) => x.metric === "steps").value, 120);
  assert.equal(rows.find((x) => x.metric === "hrv").value, 34);
  assert(!calls.includes("Active Energy"));
  a.findHealthSamples = () => [];
  assert.equal((await runShortcut(a)).event, "empty");
  a.findHealthSamples = () => {
    throw Error("denied");
  };
  assert.equal((await runShortcut(a)).event, "denied");
});
