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
  recent: null,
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

export const local = location.hostname === "127.0.0.1";
const configured = import.meta.env.VITE_API_ORIGIN || "";
export const server = /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(
  configured,
)
  ? configured
  : "";
export const secure = !!server && location.origin === server;
export const endpoint = ref(local ? "" : server),
  session = ref(""),
  busy = ref(false),
  ai = ref("off"),
  expiry = ref(null),
  issued = ref(null),
  permissions = ref(null),
  problem = ref("");
const shortcutLink = import.meta.env.VITE_SHORTCUT_URL || "";
export const installation =
  /^https:\/\/www\.icloud\.com\/shortcuts\/[a-f0-9]{32}$/i.test(shortcutLink)
    ? shortcutLink
    : "";
export const launch = "shortcuts://run-shortcut?name=TodayHealth";
export function setAI(mode) {
  if (mode === ai.value) return;
  if (mode === "off") {
    ai.value = mode;
    return;
  }
  if (!session.value) return;
  if (
    mode === "summary" &&
    !confirm(
      t(
        "允许在本页面向 Cloudflare 发送所问指标、统计周期、变化方向与覆盖等级？不附加日期、测量值或原始记录。切换模式会清空对话。",
        "Share metric, period, direction and coverage with Cloudflare on this page? No dates, values or raw records attached. Switching modes clears chat.",
      ),
    )
  )
    return;
  if (mode === "summary" || mode === "general") ai.value = mode;
}
export async function api(route, body = {}, key = session.value) {
  if (!secure && !(local && /^http:\/\/127\.0\.0\.1:\d+$/.test(endpoint.value)))
    throw Error("URL");
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), route === "ai" ? 19000 : 12000);
  try {
    const headers = { "Content-Type": "application/json" };
    if (key && key !== "cookie") headers.Authorization = "Bearer " + key;
    const r = await fetch(endpoint.value + "/" + route, {
      method: "POST",
      cache: "no-store",
      credentials: secure ? "same-origin" : "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers,
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      if (r.status === 401 && key === session.value && route !== "exchange")
        signOut();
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
    recent: null,
    sync: "",
    last: null,
  });
}
function signOut() {
  session.value = "";
  expiry.value = issued.value = permissions.value = null;
  ai.value = "off";
}
export function failure(e) {
  return (
    {
      401: t(
        "凭证无效、已使用或已过期，请重新获取。",
        "Credential invalid, used or expired.",
      ),
      403: t("未授权此操作。", "Authorization denied."),
      429: t("请求过多，请稍后再试。", "Rate limit reached. Try later."),
      422: t(
        "请核对来源、时区和授权项。",
        "Check source, time zone and permissions.",
      ),
    }[e.message] ||
    t("连接失败，请联网后重试。", "Cannot connect. Check your network.")
  );
}
export async function action(route, key = "", quiet = false) {
  if (busy.value) return false;
  busy.value = true;
  problem.value = "";
  try {
    if (route === "login") {
      const r =
        key.length === 64
          ? await api("login", { consent: true }, key)
          : await api("redeem", { consent: true, code: key }, "");
      const scope = endpoint.value + "#" + r.scope;
      if (state.scope !== scope) forget();
      state.scope = scope;
      ai.value = "off";
      session.value = secure ? "cookie" : r.key;
    } else if (route === "logout" || route === "erase") {
      await api(route, { erase: route === "erase" });
      signOut();
      forget();
      await persisted();
      toast(t("已清除同步副本", "Synced copy cleared"));
      return true;
    } else if (route === "revoke") {
      await api(route);
      expiry.value = issued.value = permissions.value = null;
    }
    let more = true,
      cursor = route === "resync" ? 0 : state.cursor,
      updates = {},
      page;
    while (more) {
      try {
        page = await api("pull", { cursor });
      } catch (e) {
        if (!online.value || ["401", "403", "429"].includes(e.message)) throw e;
        await new Promise((ok) => setTimeout(ok, 900));
        page = await api("pull", { cursor });
      }
      if (state.scope !== endpoint.value + "#" + page.scope) {
        signOut();
        throw Error("401");
      }
      for (const row of page.records) updates[row.id] = row;
      cursor = page.cursor;
      more = page.more;
    }
    if (secure) session.value = "cookie";
    if (route === "resync" || !state.cursor) state.cloud = updates;
    else Object.assign(state.cloud, updates);
    state.cursor = cursor;
    state.logs = page.logs;
    state.recent = page.recent || null;
    expiry.value = page.expiry;
    issued.value = page.issued;
    permissions.value = page.permissions;
    state.last = Date.now();
    state.sync = "ok";
    if (!quiet) toast(t("已检查云端记录", "Cloud checked"));
    return true;
  } catch (e) {
    state.sync = "error";
    problem.value = failure(e);
    if (!quiet) toast(problem.value);
    return false;
  } finally {
    busy.value = false;
  }
}
function auto() {
  if (
    !ready.value ||
    !online.value ||
    document.hidden ||
    busy.value ||
    !secure ||
    !state.scope ||
    fault.value
  )
    return;
  if (!session.value && problem.value && state.sync === "error") return;
  action("pull", "", true);
}
watch(ready, auto);
document.addEventListener("visibilitychange", auto);
window.addEventListener("online", () => {
  problem.value = "";
  auto();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) auto();
});
export async function clearLocal() {
  if (secure && session.value)
    try {
      await api("logout");
    } catch {
      toast(
        t("离线会话将在到期后失效", "Offline session expires automatically"),
      );
    }
  signOut();
  await save;
  await db.delete("local", "profile");
  location.reload();
}
