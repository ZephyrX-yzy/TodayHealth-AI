import test from "node:test";
import assert from "node:assert/strict";
import {
  normalize,
  aggregate,
  measure,
  compare,
  beforeAfter,
  question,
  compute,
  shift,
} from "../src/metrics.js";
import { targets, food } from "../src/nutrition.js";
import foods from "../src/catalog.js";
import parse from "../src/label.js";
test("legacy food library, incomplete meals, goals and label parsing", () => {
  assert.equal(foods.length, 93);
  const day = "2026-02-17";
  const state = {
    records: ["rest", "active"].map((k, i) => ({
      k,
      day,
      v: i ? 300 : 1300,
      source: "manual",
      mode: "day",
    })),
    meals: [{ day, amount: 150, food: foods[0] }],
    cloud: {},
  };
  const { v } = compute(state)[day];
  assert.equal(v.kcal, 195);
  assert.equal(v.balance, -1405);
  state.meals.push({
    day,
    food: food({ name: "X", protein: 1, base: 1, unit: "g" }),
    amount: 1,
  });
  assert.equal(compute(state)[day].v.balance, undefined);
  const p = {
    safe: true,
    age: 30,
    sex: "男",
    height: 180,
    pal: 1.2,
    mode: "减脂",
    delta: 10,
    pro: 20,
    fat: 30,
  };
  assert.equal(targets(p, 75).kcal, 1868);
  assert.deepEqual(targets({ ...p, safe: false }, 75), {});
  assert.equal(parse("每100克\n能量 418.4 kJ\n蛋白质 6 g").kcal, 100);
});
test("offsets, unit conversion, overlap, sources and missing values", () => {
  assert.equal(measure("weight", 100, "lb"), 45.35924);
  assert.equal(measure("hrv", 0.042, "s"), 42);
  assert.throws(() => measure("weight", "", "kg"));
  assert.throws(() => measure("heart", 30, "kg"));
  const a = {
    metric: "sleep",
    source: "watch",
    at: "2026-03-07T23:00:00-05:00",
    end: "2026-03-08T07:00:00-04:00",
  };
  const b = { ...a, at: "2026-03-08T06:00:00-04:00" };
  const d = "2026-03-08";
  const g = aggregate([a, b, { ...b, source: "phone" }].map(normalize));
  assert.equal(g[d].sleep.value, 7);
  assert.throws(() => normalize({ ...a, at: "2026-03-08T06:00:00" }));
  const r = {
    metric: "steps",
    date: d,
    at: a.end,
    source: "watch",
    unit: "steps",
    value: 110,
  };
  assert.equal(
    aggregate([r, { ...r, source: "phone", value: 200 }].map(normalize))[d]
      .steps.value,
    110,
  );
});
test("calendar baseline and experiment exclude event day and missing dates", () => {
  const d = "2026-02-18",
    days = Object.fromEntries(
      [-3, -1, 0, 1, 2].map((i) => [
        shift(d, i),
        { v: { hrv: i === 0 ? 99 : i < 0 ? 40 : 50 } },
      ]),
    );
  assert.equal(compare(days, "hrv", d, d).delta, 59);
  assert.equal(beforeAfter(days, "hrv", d).delta, 10);
  assert.equal(beforeAfter(days, "hrv", d).after.count, 2);
  assert.equal(question("最近一周我的睡眠怎么样？", d).from, shift(d, -6));
  assert.equal(question("我的HRV相比过去30天变化了多少？", d).from, d);
});
