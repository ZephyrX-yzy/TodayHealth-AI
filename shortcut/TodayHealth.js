// Executable reference flow for a Shortcuts author. iOS actions are supplied by the host.
// This is not a signed .shortcut. Do not paste into Safari or upload private credentials.
import { measure, normalize, shift, validDay } from "../src/metrics.js";
const catalog = [
  ["steps", "Step Count", "steps", "sum"],
  ["active", "Active Energy", "kcal", "sum"],
  ["rest", "Resting Energy", "kcal", "sum"],
  ["exercise", "Apple Exercise Time", "min", "sum"],
  ["pulse", "Resting Heart Rate", "bpm", "point"],
  ["heart", "Heart Rate", "bpm", "point"],
  ["hrv", "Heart Rate Variability (SDNN)", "ms", "point"],
  ["weight", "Body Mass", "kg", "point"],
  ["vo2", "VO₂ Max", "ml/kg/min", "point"],
  ["sleep", "Sleep Analysis", null, "interval"],
  ["workout", "Workout", null, "interval"],
];
export async function runShortcut(actions) {
  // The native adapter must provide the verified origin constant, never a URL from user input.
  const {
    readPrivateFile,
    savePrivateFile,
    askForPairCode,
    post,
    now,
    findHealthSamples,
    wait,
    notify,
  } = actions;
  let device = await readPrivateFile();
  if (!device) {
    const code = await askForPairCode();
    const r = await post("/exchange", { code });
    if (r.status !== 200 || !r.data?.key) return notify("pair-again");
    device = r.data;
    await savePrivateFile(device);
  }
  const { key, metrics, source } = device;
  const at = now(),
    today = at.slice(0, 10);
  if (!validDay(today)) return notify("check-clock");
  const queue = new Map(),
    skipped = [],
    denied = [];
  const request = async (path, body) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      let r;
      try {
        r = await post(path, body, key);
      } catch {
        r = { status: 503 };
      }
      if (r.status === 200) return r.data;
      if (r.status === 401) throw Error("pair-again");
      if (r.status === 403) throw Error("denied");
      if (r.status !== 429 && r.status < 500) throw Error("invalid");
      if (attempt < 2)
        await wait(r.status === 429 ? 60000 : 1000 * 2 ** attempt);
    }
    throw Error("retry-when-unlocked");
  };
  for (const [metric, type, unit, mode] of catalog) {
    if (!metrics.includes(metric)) continue;
    for (const day of [shift(today, -1), today]) {
      let rows;
      try {
        rows = await findHealthSamples({
          type,
          day,
          unit,
          source: mode === "sum" ? source : undefined,
          timezone: device.zone,
          // Return actual ISO local timestamps, explicit offsets and a single physical source per cumulative type.
          endExclusive: shift(day, 1),
          useEndDay: metric === "sleep",
        });
      } catch {
        denied.push(metric);
        continue;
      }
      if (!rows?.length) {
        skipped.push(metric);
        continue;
      }
      const distinct = new Map();
      let invalid = false;
      for (const row of rows) {
        if (mode === "sum" && row.source !== source) continue;
        if (
          metric === "sleep" &&
          !["asleep", "core", "deep", "rem"].includes(row.stage)
        )
          continue;
        if ((metric === "sleep" ? row.end : row.at)?.slice(0, 10) !== day)
          continue;
        if (mode === "sum" && row.end && row.end.slice(0, 10) !== day) {
          invalid = true;
          break;
        }
        const id = row.uuid || [row.source, row.at, row.end].join("/");
        distinct.set(id, row);
      }
      if (invalid || !distinct.size) {
        skipped.push(metric);
        continue;
      }
      try {
        if (mode === "sum") {
          let value = 0;
          for (const row of distinct.values()) {
            const x = measure(metric, row.value, row.unit);
            normalize({
              metric,
              date: day,
              at: row.at,
              source,
              unit,
              value: x,
            });
            value += x;
          }
          if (value <= 0) continue;
          const item = {
            metric,
            unit,
            value: +value.toFixed(5),
            source,
            date: day,
            at,
          };
          queue.set(normalize(item).id, item);
        } else
          for (const r of distinct.values()) {
            const item = { metric, source: r.source, at: r.at };
            if (mode === "interval") {
              item.end = r.end;
              if (metric === "workout") item.type = r.type || "other";
            } else {
              item.unit = unit;
              item.value = measure(metric, r.value, r.unit);
            }
            queue.set(normalize(item).id, item);
          }
      } catch {
        skipped.push(metric);
      }
    }
  }
  try {
    const rows = [...queue.values()];
    if (!rows.length) {
      const state = denied.length ? "denied" : "empty";
      await request("/status", { state });
      return notify(state);
    }
    let received = 0,
      changed = 0;
    for (let i = 0; i < rows.length; i += 40) {
      const r = await request("/ingest", { samples: rows.slice(i, i + 40) });
      received += r.received;
      changed += r.changed;
    }
    return notify("received", {
      received,
      changed,
      metrics: [...new Set(rows.map((x) => x.metric))],
      skipped: [...new Set(skipped)],
      denied: [...new Set(denied)],
    });
  } catch (e) {
    return notify(e.message);
  }
}
