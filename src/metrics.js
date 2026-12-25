import { summary, targets } from "./nutrition.js";
export const fields = {
  steps: ["步数", "Steps", "steps", 200000],
  sleep: ["睡眠", "Sleep", "h", 25],
  pulse: ["静息心率", "Resting HR", "bpm", 300],
  hrv: ["心率变异性", "HRV · SDNN", "ms", 2000],
  active: ["活动能量", "Active energy", "kcal", 20000],
  rest: ["静息能量", "Resting energy", "kcal", 10000],
  exercise: ["运动时间", "Exercise", "min", 1500],
  weight: ["体重", "Weight", "kg", 600],
  heart: ["心率", "Heart rate", "bpm", 300],
  vo2: ["心肺适能", "VO₂ max", "ml/kg/min", 150],
  water: ["饮水", "Water", "ml", 30000],
  workout: ["训练时长", "Workout", "min", 1500],
  kcal: ["饮食摄入", "Food intake", "kcal"],
  total: ["总消耗", "Expenditure", "kcal"],
  balance: ["能量平衡", "Balance", "kcal"],
  protein: ["蛋白质", "Protein", "g"],
  fat: ["脂肪", "Fat", "g"],
  carb: ["碳水", "Carbs", "g"],
  sodium: ["钠", "Sodium", "mg"],
  sugar: ["糖", "Sugars", "g"],
  fibre: ["膳食纤维", "Fibre", "g"],
};
export const keys = Object.keys(fields).filter((k) => fields[k][3]);
export const daily = [
  "steps",
  "sleep",
  "active",
  "rest",
  "exercise",
  "water",
  "workout",
];
export function validDay(d) {
  return (
    typeof d === "string" &&
    /^(19|20)\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().startsWith(d)
  );
}
export function shift(d, n) {
  return new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
}
export function localDay(t = new Date()) {
  return new Date(t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function range(from, to) {
  if (!validDay(from) || !validDay(to) || from > to) return [];
  return Array.from(
    { length: 1 + (Date.parse(to) - Date.parse(from)) / 86400000 },
    (_, i) => shift(from, i),
  );
}
export function measure(k, v, u) {
  if (
    !keys.includes(k) ||
    !["string", "number"].includes(typeof v) ||
    !/^(\d+\.?\d*|\.\d+)$/.test(String(v))
  )
    throw Error("number");
  const scale = {
    kg: { lb: 0.45359237 },
    kcal: { kJ: 1 / 4.184 },
    ms: { s: 1000 },
    min: { s: 1 / 60, h: 60 },
    h: { min: 1 / 60, s: 1 / 3600 },
    ml: { L: 1000 },
  };
  const unit = fields[k][2];
  const x = +v * (u === unit ? 1 : scale[unit]?.[u]);
  if (
    typeof u !== "string" ||
    !Number.isFinite(x) ||
    x > fields[k][3] ||
    (!daily.includes(k) && x <= 0) ||
    (k === "steps" && !Number.isInteger(x))
  )
    throw Error("unit/range");
  return +x.toFixed(5);
}
function stamp(s) {
  if (
    typeof s !== "string" ||
    !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?(Z|[+-](0\d|1[0-4]):[0-5]\d)$/.test(
      s,
    ) ||
    !validDay(s.slice(0, 10)) ||
    !Number.isFinite(Date.parse(s)) ||
    Date.parse(s) > Date.now() + 600000
  )
    throw Error("time");
  return Date.parse(s);
}
// Daily totals replace earlier snapshots. Never add overlapping device summaries.
export function normalize(r) {
  const { metric: k, at, source, unit, value, end } = r;
  if (
    !keys.includes(k) ||
    !["watch", "phone", "health", "scale"].includes(source)
  )
    throw Error("source");
  let ts = stamp(at),
    day = at.slice(0, 10),
    mode = daily.includes(k) ? "day" : "point",
    v;
  if (end != null) {
    const finish = stamp(end);
    if (
      !["sleep", "workout", "exercise"].includes(k) ||
      finish <= ts ||
      finish - ts > 86400000
    )
      throw Error("interval");
    mode = "interval";
    if (k === "sleep") day = end.slice(0, 10);
    v = (finish - ts) / (k === "sleep" ? 3600000 : 60000);
  } else {
    if (mode === "day") {
      if (!validDay(r.date) || r.date > day) throw Error("date");
      day = r.date;
    }
    v = measure(k, value, unit);
  }
  const type =
    k === "workout" &&
    ["run", "walk", "bike", "swim", "strength", "other"].includes(r.type)
      ? r.type
      : null;
  return {
    id: [source, k, mode, mode === "day" ? day : ts].join("/"),
    day,
    k,
    mode,
    source,
    at,
    ts,
    end: end ?? null,
    v,
    type,
  };
}
export function aggregate(records) {
  const buckets = new Map(),
    result = {};
  for (const r of records) {
    const key = r.day + r.k;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r);
  }
  for (const rows of buckets.values()) {
    const { day, k } = rows[0];
    const source = ["manual", "watch", "scale", "health", "phone"].find((s) =>
      rows.some((r) => r.source === s),
    );
    const a = rows
      .filter((r) => r.source === source)
      .sort((a, b) => a.ts - b.ts);
    const snap = a.filter((r) => r.mode === "day").at(-1);
    let v = snap?.v;
    if (!snap && a[0].mode === "interval") {
      let last = 0,
        ms = 0;
      for (const r of a) {
        const end = Date.parse(r.end);
        ms += Math.max(0, end - Math.max(last, r.ts));
        last = Math.max(last, end);
      }
      v = ms / (k === "sleep" ? 3600000 : 60000);
    } else if (!snap)
      v = ["weight", "vo2"].includes(k) ? a.at(-1).v : mean(a.map((r) => r.v));
    (result[day] ??= {})[k] = { value: v, source };
  }
  return result;
}
export function compute(state) {
  const groups = aggregate([...state.records, ...Object.values(state.cloud)]);
  const days = {};
  for (const [day, h] of Object.entries(groups)) days[day] = { h, items: [] };
  for (const m of state.meals)
    (days[m.day] ??= { h: {}, items: [] }).items.push(m);
  for (const [day, row] of Object.entries(days)) {
    const { v, partial } = summary({ days }, day);
    if (
      v.active != null &&
      v.rest != null &&
      row.h.active.source === row.h.rest.source
    )
      v.total = v.active + v.rest;
    if (v.total != null && v.kcal != null && !partial.kcal)
      v.balance = v.kcal - v.total;
    Object.assign(row, { v, partial });
  }
  return days;
}
export function goals(profile, days, d) {
  const latest = Object.keys(days)
    .filter((x) => x <= d && days[x].v.weight != null)
    .sort()
    .at(-1);
  const calc = targets(
    profile,
    latest ? days[latest].v.weight : profile.weight,
  );
  return {
    ...calc,
    ...Object.fromEntries(
      Object.entries(profile.custom || {}).filter(([, v]) => Number(v) > 0),
    ),
  };
}
function mean(xs) {
  return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null;
}
export function stats(days, k, from, to) {
  const dates = range(from, to);
  const xs = dates
    .map((d) => (days[d]?.partial?.[k] ? null : days[d]?.v[k]))
    .filter(Number.isFinite);
  return {
    from,
    to,
    count: xs.length,
    n: dates.length,
    avg: mean(xs),
    min: xs.length ? Math.min(...xs) : null,
    max: xs.length ? Math.max(...xs) : null,
  };
}
export function compare(days, k, from, to, length = 30) {
  const now = stats(days, k, from, to),
    base = stats(days, k, shift(from, -length), shift(from, -1));
  const delta = now.count && base.count ? now.avg - base.avg : null;
  return {
    now,
    base,
    delta,
    percent:
      delta != null && base.avg ? (delta / Math.abs(base.avg)) * 100 : null,
    adequate:
      base.count >= Math.ceil(length * 0.7) &&
      now.count >= Math.ceil(now.n * 0.7),
  };
}
export function beforeAfter(days, k, d, n = 3) {
  const a = stats(days, k, shift(d, -n), shift(d, -1)),
    b = stats(days, k, shift(d, 1), shift(d, n));
  return {
    before: a,
    after: b,
    delta: a.count && b.count ? b.avg - a.avg : null,
  };
}
export function question(q, d) {
  const patterns = {
    hrv: /hrv|心率变异|sdnn/i,
    pulse: /静息心率|rhr|resting heart/i,
    heart: /心率|heart/i,
    sleep: /睡|sleep/i,
    weight: /体重|weight/i,
    steps: /步数|走路|steps/i,
    workout: /训练|workout/i,
    exercise: /运动|exercise/i,
    vo2: /心肺|vo[₂2]/i,
    active: /活动能|active/i,
    rest: /静息能|resting energy/i,
    kcal: /摄入|吃|intake|calories/i,
    total: /消耗|expenditure/i,
    water: /水|water/i,
    protein: /蛋白|protein/i,
    balance: /平衡|balance/i,
  };
  const k = Object.keys(patterns).find((k) => patterns[k].test(q));
  const against = /相比|对比|比较|compared|versus|\bvs\b/i.test(q);
  const len = (s) =>
    Number(s.match(/(90|30|14|7|3)\s*(?:天|日|days?)/i)?.[1]) ||
    (/月|month/i.test(s) ? 30 : /周|星期|week/i.test(s) ? 7 : 1);
  const [first, other] = q.split(/相比|对比|比较|compared|versus|\bvs\b/i);
  const n = len(first);
  const to = /昨天|昨日|yesterday/i.test(q) ? shift(d, -1) : d;
  return {
    k,
    from: shift(to, 1 - n),
    to,
    length: against && len(other) > 1 ? len(other) : 30,
  };
}
