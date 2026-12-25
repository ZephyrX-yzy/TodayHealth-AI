<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue";
import {
  Watch,
  ChevronRight,
  Check,
  LockKeyhole,
  X,
  RefreshCw,
  ShieldCheck,
  Download,
} from "lucide-vue-next";
import {
  state,
  local,
  secure,
  t,
  server,
  session,
  busy,
  endpoint,
  expiry,
  issued,
  api,
  action,
  problem,
  failure,
  permissions,
  online,
  label,
  installation,
  launch,
} from "./store.js";
const props = defineProps({ compact: Boolean });
const outside = !local && !secure;
const dialog = ref(),
  step = ref(1),
  code = ref(""),
  expires = ref(0),
  clock = ref(Date.now()),
  input = ref(""),
  consent = ref(false),
  error = ref(""),
  working = ref(false),
  source = ref("watch"),
  selected = ref(["steps"]),
  started = ref(0),
  file = ref(null),
  copied = ref(false);
const granted = ref([]);
const metrics = [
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
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const left = computed(() =>
  Math.max(0, Math.ceil((expires.value - clock.value) / 1000)),
);
const current = computed(() => session.value && expiry.value > clock.value);
const receipt = computed(
  () => state.recent || state.logs.find((x) => x.event === "received"),
);
const last = computed(() => state.logs.find((x) => !x.event.startsWith("ai-")));
const failed = computed(
  () =>
    ({
      invalid: t("格式或数值无效", "Invalid sample"),
      empty: t(
        "未读到样本，请检查健康权限",
        "No samples. Check Health access.",
      ),
      denied: t("权限不足，请核对授权", "Permission denied"),
      failed: t("上传失败，请解锁后重试", "Upload failed. Unlock and retry."),
    })[last.value?.event],
);
const fresh = computed(
  () =>
    current.value && receipt.value && receipt.value.time >= (issued.value || 0),
);
const status = computed(() =>
  !online.value
    ? t("离线 · 显示本机副本", "Offline · local copy")
    : state.sync === "error"
      ? problem.value || t("上次拉取失败", "Refresh failed")
      : !session.value
        ? state.scope
          ? t("需要重新登录", "Sign in again")
          : t("尚未连接", "Not connected")
        : !current.value
          ? t("未配对", "Unpaired")
          : failed.value ||
            (fresh.value
              ? t("已同步", "Synced")
              : t("已配对 · 等待首次上传", "Paired · awaiting first upload")),
);
const receiptLabels = computed(() => {
  try {
    return JSON.parse(receipt.value?.metrics || "[]")
      .map(label)
      .join(" · ");
  } catch {
    return "";
  }
});
const entries = computed(() => Object.values(state.cloud));
const synced = computed(() =>
  [...new Set(entries.value.map((r) => r.k))].map(label).join(" · "),
);
const runLink = launch;
const isolated = server + import.meta.env.BASE_URL + "#connect";
function time(v) {
  return new Date(v).toLocaleString();
}
function open() {
  consent.value = false;
  input.value = "";
  error.value = "";
  step.value = 1;
  selected.value = permissions.value?.metrics || ["steps"];
  source.value = permissions.value?.source || "watch";
  if (code.value && left.value > 0) {
    step.value = 2;
    selected.value = granted.value;
  } else if (file.value) step.value = 3;
  dialog.value.showModal();
}
function close() {
  if (
    file.value &&
    !confirm(
      t(
        "凭证尚未保存，关闭后需重新配对。继续吗？",
        "Unsaved credential. Closing requires re-pairing. Continue?",
      ),
    )
  )
    return;
  file.value = null;
  input.value = "";
  dialog.value.close();
  if (location.hash === "#connect")
    history.replaceState(null, "", location.pathname);
}
function clearPair() {
  code.value = "";
  expires.value = 0;
  file.value = null;
  started.value = 0;
}
watch(session, (s) => {
  if (!s) clearPair();
});
let timer, checking;
onMounted(() => {
  if (outside) return;
  if (location.hash === "#connect" && !state.scope) open();
  if (location.hash === "#connect" && state.scope)
    history.replaceState(null, "", location.pathname);
  timer = setInterval(() => {
    clock.value = Date.now();
    if (!left.value && code.value) code.value = "";
  }, 1000);
  checking = setInterval(() => {
    if (
      dialog.value.open &&
      step.value >= 2 &&
      online.value &&
      session.value &&
      !document.hidden &&
      !busy.value &&
      (step.value === 2
        ? left.value > 0
        : !fresh.value && clock.value - started.value < 600000)
    )
      action("pull", "", true);
  }, 6000);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  clearInterval(checking);
  clearPair();
});
watch(issued, (v, prev) => {
  if (v && v !== prev && v >= started.value && step.value === 2) {
    code.value = "";
    step.value = 3;
  }
});
async function resume() {
  if (!input.value.trim() || !consent.value) return;
  const secret = input.value.trim();
  input.value = "";
  if (await action("login", secret, true)) {
    if (current.value) {
      step.value = 3;
      started.value = Date.now();
    }
  }
}
async function pair() {
  error.value = "";
  if (!selected.value.length || !consent.value) return;
  working.value = true;
  try {
    if (!session.value) {
      const secret = input.value.trim();
      input.value = "";
      if (!(await action("login", secret, true))) return;
    }
    if (
      current.value &&
      !confirm(
        t(
          "新配对兑换后，旧设备将停止上传。继续吗？",
          "Redeeming a new code will revoke the previous device. Continue?",
        ),
      )
    )
      return;
    const r = await api("pair", {
      consent: true,
      metrics: selected.value,
      source: source.value,
      zone,
    });
    clearPair();
    granted.value = [...selected.value];
    code.value = r.code;
    expires.value = r.expiry;
    started.value = r.expiry - 300000;
    step.value = 2;
  } catch (e) {
    error.value = failure(e);
  } finally {
    working.value = false;
  }
}
async function prepareFile() {
  working.value = true;
  error.value = "";
  try {
    const r = await api("exchange", { code: code.value, stepsOnly: true }, "");
    code.value = "";
    file.value = new File(["Bearer " + r.key], "TodayHealth-device.txt", {
      type: "text/plain",
    });
    step.value = 3;
    await action("pull", "", true);
  } catch (e) {
    error.value = failure(e);
  } finally {
    working.value = false;
  }
}
async function saveFile() {
  const f = file.value;
  if (!f) return;
  try {
    if (navigator.canShare?.({ files: [f] }))
      await navigator.share({ files: [f] });
    else {
      const u = URL.createObjectURL(f),
        a = document.createElement("a");
      a.href = u;
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 15000);
    }
    file.value = null;
  } catch {
    error.value = t(
      "未保存，请重试或重新配对。",
      "Not saved. Retry or pair again.",
    );
  }
}
async function manage(route) {
  if (
    route === "revoke" &&
    !confirm(
      t(
        "停止设备上传并作废未使用的配对码？已同步记录会保留。",
        "Stop uploads and cancel pending codes? Synced records remain.",
      ),
    )
  )
    return;
  if (
    route === "erase" &&
    !confirm(
      t(
        "删除全部云端记录、配对和登录会话？",
        "Erase all server records, devices and sessions?",
      ),
    )
  )
    return;
  if ((await action(route)) && ["logout", "erase", "revoke"].includes(route))
    clearPair();
}
async function copyURL() {
  try {
    await navigator.clipboard.writeText(endpoint.value + "/steps");
    copied.value = true;
  } catch {
    error.value = t(
      "请在高级设置中复制步数接收地址。",
      "Copy the steps endpoint in Advanced.",
    );
  }
}
</script>
<template>
  <section class="apple card" :class="{ compact }">
    <div class="spread wrap">
      <div class="row">
        <i class="badge"><Watch /></i>
        <div>
          <h2>Apple Health</h2>
          <small role="status">{{
            outside
              ? t("在独立安全页面管理连接", "Connect on a dedicated origin")
              : status
          }}</small>
        </div>
      </div>
      <div class="row wrap">
        <a
          v-if="outside && server"
          class="primary applebtn"
          :href="isolated"
          target="_blank"
          rel="noopener noreferrer"
          :title="t('在新标签页打开独立登录站点','Open the isolated site in a new tab')"
          >{{ t("连接 Apple Health", "Connect Apple Health") }}<ChevronRight
        /></a>
        <small v-else-if="outside">{{
          t("尚未配置专用服务", "Dedicated service not configured")
        }}</small>
        <template v-else>
          <button
            v-if="current"
            class="link"
            :disabled="busy || !online"
            @click="action('pull')"
          >
            <RefreshCw />{{ t("刷新", "Sync") }}
          </button>
          <button
            class="primary"
            :disabled="busy"
            data-test="connect"
            @click="open"
          >
            {{
              current
                ? t("管理连接", "Manage")
                : t("连接 Apple Health", "Connect Apple Health")
            }}
          </button>
        </template>
      </div>
    </div>
    <small v-if="receipt" class="receipt"
      >{{ t("最近接收", "Last upload") }} · {{ time(receipt.time) }} ·
      {{ receipt.n }} {{ t("条", "records") }} · {{ receiptLabels }}</small
    >
    <template v-if="!compact"
      ><small v-if="entries.length"
        >{{ t("已拉取", "Downloaded") }} {{ entries.length }}
        {{ t("条", "entries") }} · {{ synced }}</small
      >
      <p v-if="outside">
        {{
          t(
            "GitHub Pages 上的其他同源网站可能访问本机存储。连接后请收藏专用站点，两个站点的本机记录分别保存，旧数据不会移动。",
            "GitHub Pages shares storage with other projects. Bookmark the dedicated site. Each site keeps its existing local entries separately.",
          )
        }}
      </p>
      <template v-else>
        <div class="row wrap" v-if="current">
          <a class="link" :href="runLink">{{
            t("立即补传", "Run Shortcut")
          }}</a><button class="link" @click="open">
            {{ t("重新配对", "Pair again") }}</button
          ><button class="danger" :disabled="busy" @click="manage('revoke')">
            {{ t("撤销配对", "Revoke") }}
          </button>
        </div>
        <details>
          <summary>{{ t("设置自动化", "Set up automation") }}</summary>
          <p>
            {{
              t(
                "快捷指令 → 自动化 → 特定时间 → 每天 → 立即运行 → TodayHealth。将指令添加到主屏幕可补传。锁屏读数未实测，遇到失败请解锁重试。",
                "Shortcuts → Automation → Time of Day → Daily → Run Immediately → TodayHealth. Add to Home Screen for retries. Locked runs unverified.",
              )
            }}
          </p>
        </details>
        <details>
          <summary>{{ t("高级设置与记录", "Advanced and history") }}</summary>
          <p>
            {{ endpoint }}/steps<br />{{ zone }} ·
            {{ expiry ? time(expiry) : "—" }}
          </p>
          <small v-if="permissions"
            >{{ permissions.metrics.map(label).join(" · ") }} ·
            {{ permissions.source }} · {{ permissions.zone }}</small
          >
          <div class="row wrap" v-if="session">
            <button :disabled="busy" @click="manage('resync')">
              {{ t("全量重拉", "Reload all") }}</button><button
              :disabled="busy"
              @click="manage('logout')"
            >
              {{
                t("退出并清除同步副本", "Sign out and clear synced copy")
              }}</button
            ><button class="danger" :disabled="busy" @click="manage('erase')">
              {{ t("删除云端数据", "Erase cloud") }}
            </button>
          </div>
          <small v-for="(r, i) in state.logs" :key="i"
            >{{ time(r.time) }} · {{ r.event }} × {{ r.n }}</small
          >
        </details></template
      >
      <a class="link" href="./shortcuts.html" target="_blank" rel="noopener">{{
        t("iPhone 安装说明 ↗", "iPhone guide ↗")
      }}</a>
    </template>
    <dialog
      v-if="!outside"
      ref="dialog"
      class="wizard"
      @cancel.prevent="close"
      aria-labelledby="apple-heading"
      @close="input = ''"
    >
      <div class="spread">
        <h2 id="apple-heading"><Watch />Apple Health</h2>
        <button aria-label="Close" @click="close"><X /></button>
      </div>
      <ol class="apple-steps">
        <li
          v-for="(title, i) in [
            t('授权', 'Allow'),
            t('配对', 'Pair'),
            t('同步', 'Sync'),
          ]"
          :key="i"
          :aria-current="step === i + 1 ? 'step' : null"
          :class="{ done: step > i }"
        >
          <b>{{ i + 1 }}</b>{{ title }}
        </li>
      </ol>
      <form v-if="step === 1" @submit.prevent="pair">
        <h2>{{ t("只同步你选择的指标", "Choose what to share") }}</h2>
        <p>
          {{
            t(
              "选中的指标经 iPhone 快捷指令传至 Cloudflare D1，服务运营方可处理数据。浏览器会保留未加密副本，删除后云端可恢复窗口为 7 天。饮食、实验和手填记录留在本机。",
              "Selected metrics go to Cloudflare D1 through Shortcuts. Operators can process them. Browser copies are unencrypted. Recovery lasts 7 days. Food and manual entries stay local.",
            )
          }}
        </p>
        <label class="check"
          ><input type="checkbox" value="steps" v-model="selected" />{{
            label("steps")
          }}</label
        >
        <details class="more-metrics">
          <summary>
            {{ t("更多指标 · 完整版", "More metrics · full version") }} ({{
              selected.filter((k) => k !== "steps").length
            }})
          </summary>
          <div class="choices">
            <label v-for="k in metrics.slice(1)" :key="k" class="check"
              ><input type="checkbox" :value="k" v-model="selected" />{{
                label(k)
              }}</label
            >
          </div>
        </details>
        <small v-if="!installation">{{
          t(
            "简版支持步数。其他指标需完整版指令和设备支持。",
            "The no-JSON setup sends steps only. Other types require the full Shortcut and device support.",
          )
        }}</small>
        <label
          >{{ t("累计数据只选一台设备", "One source for daily totals")
          }}<select v-model="source">
            <option value="watch">Apple Watch</option>
            <option value="phone">iPhone</option>
          </select></label
        >
        <label v-if="local && !session"
          >Local test API<input
            aria-label="Worker"
            type="url"
            required
            v-model="endpoint"
        /></label>
        <template v-if="!session">
          <label
            ><LockKeyhole size="16" />
            {{
              t(
                "一次性登录码或个人密钥",
                "One-time login code or personal key",
              )
            }}<input
              type="password"
              autocomplete="off"
              autocapitalize="none"
              spellcheck="false"
              aria-label="Login key"
              maxlength="64"
              required
              v-model.trim="input"
          /></label>
          <small>{{
            t(
              "在电脑项目内双击「生成登录码.cmd」。只在当前专用站点输入，不要分享。",
              "Run the login-code launcher on your PC. Never share the code.",
            )
          }}</small></template
        >
        <label class="check"
          ><input
            type="checkbox"
            required
            v-model="consent"
            aria-label="Consent"
          />{{
            t(
              "我同意上述存储和所选范围，授权此设备上传。",
              "I consent to storage and the selected upload scope.",
            )
          }}</label
        >
        <button
          v-if="!session && state.scope"
          type="button"
          class="wide link"
          :disabled="!consent || !input || busy || !online"
          @click="resume"
        >
          {{ t("仅登录并恢复同步", "Sign in to resume") }}
        </button>
        <button
          class="primary wide"
          :disabled="!selected.length || !consent || working || busy || !online"
        >
          {{ t("授权并生成配对码", "Authorize and pair") }}
        </button>
      </form>
      <template v-else-if="step === 2">
        <h2>{{ t("在 iPhone 上配对", "Pair your iPhone") }}</h2>
        <template v-if="left && code">
          <small>{{ t("一次有效，剩余", "One use only") }} {{ left }} s</small>
          <code class="paircode" data-test="pair-code">{{ code }}</code>
          <template v-if="installation"
            ><a
              class="primary applebtn"
              :href="installation"
              target="_blank"
              rel="noreferrer"
              >{{ t("安装快捷指令", "Install Shortcut") }}</a
            >
            <p>
              {{
                t(
                  "运行 TodayHealth，输入上面的配对码，再允许所选健康权限。",
                  "Run TodayHealth and enter your pairing code. Allow the selected Health permissions.",
                )
              }}
            </p></template
          >
          <p v-else>
            {{
              t(
                "尚无已验证的 iCloud 安装链接。步数简版可直接兑换配对码，无需手输。请在 iPhone 本机操作。",
                "No verified iCloud install link yet. Redeem directly on the iPhone for the steps-only method.",
              )
            }}
          </p>
          <button
            v-if="selected.includes('steps')"
            class="primary wide"
            :disabled="working"
            @click="prepareFile"
          >
            {{ t("兑换步数简版凭证", "Redeem for steps") }}
          </button>
          <small>{{
            t(
              "凭证只可上传，不可读取。90 天后过期，可随时撤销。",
              "Write-only. Expires in 90 days. Revoke anytime.",
            )
          }}</small>
        </template>
        <p v-else>
          {{
            t("配对码已过期，请重新生成。", "Pairing code expired. Start over.")
          }}
        </p>
        <button @click="step = 1">{{ t("返回授权", "Back") }}</button>
      </template>
      <template v-else>
        <h2>{{ status }}</h2>
        <div v-if="file">
          <p>
            {{
              t(
                "选「存储到文件」→「我的 iPhone」，不要存至共享文件夹或发送给他人。本站不保存这份凭证，丢失请重新配对。",
                "Save to Files → On My iPhone. Do not share or upload. Pair again if lost.",
              )
            }}
          </p>
          <button class="primary wide" @click="saveFile">
            <Download />{{ t("保存专用凭证文件", "Save private device file") }}
          </button>
        </div>
        <template v-if="fresh && !failed"
          ><p>
            <Check /> {{ synced }} · {{ entries.length }}
            {{ t("条", "records") }} · {{ time(receipt.time) }}
          </p></template
        >
        <template v-else
          ><p>
            {{
              t(
                "首次使用步数简版，请按说明创建一次 TodayHealth。允许读取步数并运行，回到这里自动检查。",
                "For steps, create TodayHealth once using the guide. Allow step access and run, then return here.",
              )
            }}
          </p>
          <button class="link" @click="copyURL">
            {{
              copied
                ? t("地址已复制", "Copied")
                : t("复制接收地址", "Copy receiver URL")
            }}
          </button>
          <a
            href="./shortcuts.html"
            target="_blank"
            rel="noopener"
            class="link"
            >{{ t("查看简版步骤 ↗", "Open steps guide ↗") }}</a
          ></template
        >
        <p>
          {{
            t(
              "自动化 → 特定时间 → 每天 → 立即运行 → TodayHealth。锁屏时可能无法读取，请解锁补传。",
              "Automation → Time of Day → Daily → Run Immediately → TodayHealth. Unlock and retry if needed.",
            )
          }}
        </p>
        <div class="row wrap">
          <a class="primary applebtn" :href="runLink">{{
            t("运行 TodayHealth", "Run TodayHealth")
          }}</a><button class="link" :disabled="busy" @click="action('pull')">
            <RefreshCw />{{ t("检查结果", "Check") }}
          </button>
        </div>
        <button class="wide" @click="close">
          {{ t("返回网站", "Back to site") }}
        </button>
      </template>
      <p v-if="problem || error" role="alert">{{ error || problem }}</p>
    </dialog>
  </section>
</template>
<style scoped>
.apple {
  margin-bottom: 18px;
  padding: 18px 22px;
}
.compact {
  padding: 13px 20px;
}
.apple .badge {
  --tone: var(--accent);
}
.applebtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 12px;
  font-weight: 600;
}
.apple h2 {
  font-size: 1rem;
}
.receipt {
  margin-top: 8px;
}
.wizard {
  width: min(94vw, 530px);
}
.apple-steps {
  display: flex;
  list-style: none;
  padding: 0;
  gap: 9px;
  margin: 18px 0;
}
.apple-steps li {
  flex: 1;
  padding: 7px;
  background: var(--bg);
  color: var(--muted);
  font-size: 0.84rem;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.apple-steps li.done {
  background: var(--tint);
  color: var(--accent);
}
.apple-steps b {
  border: 1px solid currentColor;
  border-radius: 50%;
  width: 21px;
  text-align: center;
}
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 9px;
  margin-bottom: 10px;
}
.choices label {
  margin: 0;
}
.paircode {
  display: block;
  user-select: all;
  background: var(--tint);
  border-radius: 12px;
  padding: 14px 6px;
  font-size: clamp(0.85rem, 4vw, 1.1rem);
  margin: 16px 0;
  text-align: center;
}
.wizard p {
  font-size: 0.86rem;
}
.wizard .link {
  margin-right: 8px;
}
.wizard [role="alert"] {
  color: var(--ink);
  background: var(--tint);
  padding: 12px;
  border-radius: 10px;
}
@media (max-width: 600px) {
  .apple {
    padding: 15px;
  }
  .apple .primary,
  .applebtn {
    padding: 9px 11px;
    font-size: 0.88rem;
  }
  .apple .spread {
    gap: 8px;
  }
  .wizard {
    padding: 18px;
  }
  .wizard .spread {
    align-items: flex-start;
  }
  .apple .compact {
    padding: 12px;
  }
  .choices {
    font-size: 0.82rem;
  }
}
</style>
