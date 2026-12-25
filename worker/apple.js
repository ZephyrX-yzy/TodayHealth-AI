export const metrics = [
  "steps",
  "active",
  "pulse",
  "heart",
  "hrv",
  "sleep",
  "weight",
  "vo2",
  "exercise",
  "rest",
  "workout",
];
export function authorize(data) {
  if (
    !Array.isArray(data.metrics) ||
    !data.metrics.length ||
    data.metrics.length > metrics.length ||
    data.metrics.some((k) => !metrics.includes(k))
  )
    throw Error();
  if (
    !(
      ["watch", "phone"].includes(data.source) ||
      (data.source === "health" &&
        data.metrics.length === 1 &&
        data.metrics[0] === "steps")
    ) ||
    typeof data.zone !== "string" ||
    data.zone.length > 60
  )
    throw Error();
  new Intl.DateTimeFormat("en", { timeZone: data.zone });
  return JSON.stringify({
    metrics: [...new Set(data.metrics)],
    source: data.source,
    zone: data.zone,
  });
}
export function dailySteps(value, prefs, now) {
  if (
    !prefs ||
    !prefs.metrics.includes("steps") ||
    !/^\d{1,6}$/.test(value) ||
    Number(value) === 0
  )
    throw Error();
  // A minimal single-source Shortcut sends only today's numeric total.
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: prefs.zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const date = [parts.year, parts.month, parts.day].join("-");
  const local = date + "T" + [parts.hour, parts.minute, parts.second].join(":");
  const offset = Math.round((Date.parse(local + "Z") - now) / 60000);
  const abs = Math.abs(offset);
  const at =
    local +
    (offset < 0 ? "-" : "+") +
    String(Math.floor(abs / 60)).padStart(2, "0") +
    ":" +
    String(abs % 60).padStart(2, "0");
  return {
    metric: "steps",
    source: prefs.source,
    unit: "steps",
    date,
    at,
    value: Number(value),
  };
}
export function cookie(key) {
  return (
    "__Host-th=" +
    key +
    "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
    (key ? 86400 : 0)
  );
}
