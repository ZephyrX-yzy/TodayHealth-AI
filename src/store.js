import { openDB } from "idb";
import { reactive, ref, watch, computed, nextTick } from "vue";
import { localDay, shift, compute, goals, fields, compare } from "./metrics.js";
export const defaults = () => ({
  lang: 0,
  theme: "auto",
  profile: { mode: "维持", pro: 20, fat: 30, delta: 5, pal: 1.375, custom: {} },
  records: [],
  cloud: {},
  meals: [],
  events: [],
  stars: [],
  cursor: 0,
  logs: [],
  sync: "",
  scope: "",
  last: null,
});
export const state = reactive(defaults()),
  today = ref(localDay()),
  date = ref(today.value),
  ready = ref(false),
  fault = ref(false),
  notice = ref(""),
  online = ref(navigator.onLine);
export const en = computed(() => state.lang === 1),
  t = (zh, eng) => (en.value ? eng : zh);
export const label = (k) => fields[k]?.[state.lang] || k;
export const unit = (k) => (k === "steps" ? t("步", "steps") : fields[k][2]);
export const fmt = (v) =>
  v == null
    ? "—"
    : Number(v).toLocaleString(t("zh-CN", "en-US"), {
        maximumFractionDigits: 2,
      });
export const diff = (v) => (v == null ? "—" : (v > 0 ? "+" : "") + fmt(v));
export const cal = (d) =>
  new Date(d + "T12:00").toLocaleDateString(t("zh-CN", "en-US"), {
    month: "short",
    day: "numeric",
    weekday: "short",
  });
export const days = computed(() => compute(state)),
  day = computed(
    () => days.value[date.value] || { v: {}, h: {}, items: [], partial: {} },
  ),
  goal = computed(() => goals(state.profile, days.value, date.value));
export const progress = (k) =>
  goal.value[k] && day.value.v[k] != null
    ? Math.round((100 * day.value.v[k]) / goal.value[k])
    : null;
export const report = (k, n = 1, end = date.value, length = 30) =>
  compare(days.value, k, shift(end, 1 - n), end, length);
let timeout,
  db,
  save = Promise.resolve(),
  revision = 0;
export function toast(msg) {
  notice.value = msg;
  clearTimeout(timeout);
  timeout = setTimeout(() => (notice.value = ""), 4500);
}
export async function persisted() {
  await nextTick();
  await save;
  return !fault.value;
}
const storage = openDB("todayhealth-ai-v1", 1, {
  upgrade(d) {
    d.createObjectStore("local");
  },
});
storage
  .then(async (d) => {
    db = d;
    const row = await d.get("local", "profile");
    if (row) {
      Object.assign(state, row.data);
      revision = row.revision;
    }
    ready.value = true;
    watch(
      state,
      () => {
        const data = JSON.parse(JSON.stringify(state));
        save = save
          .then(async () => {
            if (fault.value) return;
            const tx = db.transaction("local", "readwrite");
            if (((await tx.store.get("profile"))?.revision || 0) !== revision) {
              fault.value = true;
              return;
            }
            await tx.store.put({ data, revision: ++revision }, "profile");
            await tx.done;
          })
          .catch(() => (fault.value = true));
      },
      { flush: "post" },
    );
  })
  .catch(() => (fault.value = true));
watch(
  () => [state.theme, state.lang],
  () => {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.lang = t("zh-CN", "en");
  },
  { immediate: true },
);
for (const ev of ["offline", "online"])
  window.addEventListener(ev, () => (online.value = navigator.onLine));
window.addEventListener("pwa-error", () =>
  toast(
    t(
      "离线安装失败，请联网重试",
      "Offline install failed. Reconnect to retry.",
    ),
  ),
);
setInterval(() => {
  const d = localDay();
  if (date.value === today.value) date.value = d;
  today.value = d;
}, 30000);
export function exportData() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 1, ...state }, null, 2)], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "TodayHealth-" + today.value + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const session = ref(""),
  endpoint = ref(import.meta.env.VITE_API_ORIGIN || ""),
  busy = ref(false),
  device = ref(""),
  ai = ref("off"),
  expiry = ref(null);
export async function api(route, body = {}, key = session.value) {
  const base = new URL(endpoint.value);
  if (
    base.origin !== endpoint.value ||
    !(
      base.protocol === "https:" ||
      (base.hostname === "127.0.0.1" && location.hostname === "127.0.0.1")
    )
  )
    throw Error("URL");
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(base.origin + "/" + route, {
      method: "POST",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      if (r.status === 401 && key === session.value) signOut();
      throw Error(String(r.status));
    }
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}
function forget() {
  Object.assign(state, {
    cloud: {},
    cursor: 0,
    scope: "",
    logs: [],
    sync: "",
    last: null,
  });
}
function signOut() {
  session.value = device.value = "";
  expiry.value = null;
  ai.value = "off";
}
export async function action(route, key = "") {
  if (busy.value) return;
  busy.value = true;
  try {
    if (route === "login") {
      const r = await api("login", { consent: true }, key);
      const scope = endpoint.value + "#" + r.scope;
      if (state.scope !== scope) forget();
      state.scope = scope;
      session.value = r.key;
    } else if (route === "pair") {
      const r = await api("pair", { consent: true });
      device.value = r.key;
      expiry.value = r.expiry;
      return;
    } else if (route === "logout" || route === "erase") {
      await api(route, { erase: route === "erase" });
      signOut();
      forget();
      toast(t("已清除同步副本", "Synced copy cleared"));
      return;
    } else if (route === "revoke") {
      await api(route);
      device.value = "";
      expiry.value = null;
    }
    if (route === "resync") state.cursor = 0;
    let more = true;
    while (more) {
      let r;
      try {
        r = await api("pull", { cursor: state.cursor });
      } catch (e) {
        if (!session.value || !online.value) throw e;
        await new Promise((ok) => setTimeout(ok, 800));
        r = await api("pull", { cursor: state.cursor });
      }
      if (!state.cursor) state.cloud = {};
      for (const row of r.records) state.cloud[row.id] = row;
      state.cursor = r.cursor;
      state.logs = r.logs;
      expiry.value = r.expiry;
      more = r.more;
    }
    state.last = Date.now();
    state.sync = "ok";
    toast(t("已检查云端记录", "Cloud checked"));
  } catch (e) {
    state.sync = "error";
    toast(
      t(
        "操作失败，请检查网络、地址或凭证 · ",
        "Check connection, URL or credentials · ",
      ) + e.message,
    );
  } finally {
    busy.value = false;
  }
}
export async function clearLocal() {
  signOut();
  await save;
  await db.delete("local", "profile");
  location.reload();
}
