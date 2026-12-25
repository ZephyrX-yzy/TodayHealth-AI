<script setup>
import { computed, ref, watch } from "vue";
import {
  Sparkles,
  ArrowUpRight,
  Trash2,
  Send,
  FlaskConical,
} from "lucide-vue-next";
import { trend, publicQuestion } from "./chat.js";
import { question, compare, fields, beforeAfter, shift } from "./metrics.js";
import {
  state,
  t,
  date,
  today,
  fmt,
  diff,
  label,
  unit,
  days,
  report,
  session,
  ai,
  setAI,
  server,
  secure,
  local,
  action,
  busy,
  api,
  online,
} from "./store.js";
const emit = defineEmits(["go"]);
const n = ref(1),
  q = ref(""),
  asked = ref(null),
  activity = ref(""),
  metric = ref("sleep"),
  eventDay = ref(date.value);
const analysis = computed(() =>
  ["sleep", "hrv", "pulse", "steps", "exercise", "kcal", "weight"].map((k) => ({
    k,
    ...report(k, n.value),
  })),
);
const result = computed(() => {
  if (!asked.value) return;
  const { k, from, to, length } = asked.value;
  return k ? { k, ...compare(days.value, k, from, to, length) } : null;
});
const experiments = computed(() =>
  state.events.map((e) => ({ ...e, ...beforeAfter(days.value, e.k, e.day) })),
);
const next = computed(
  () => analysis.value.find((a) => !a.now.count)?.k || "sleep",
);
const status = ref(""),
  thinking = ref(false);
function describe(a) {
  const v = a.now;
  if (!v.count) return t("暂无有效数据", "No valid entries");
  return (
    fmt(v.avg) +
    " " +
    unit(a.k) +
    " · " +
    v.count +
    "/" +
    v.n +
    t(" 天", " days") +
    (a.delta != null
      ? " · Δ " +
        diff(a.delta) +
        (a.percent == null ? "" : " (" + diff(a.percent) + "%)")
      : t(" · 无基线", " · No baseline"))
  );
}
const code = ref("");
async function login() {
  const value = code.value.trim();
  code.value = "";
  if (value) await action("login", value);
}
const history = ref([]);
const modes = {
  off: ["仅本地", "Local only"],
  general: ["AI 普通问答", "AI chat"],
  summary: ["AI 授权复盘", "AI review"],
};
function clearChat() {
  history.value = [];
  asked.value = null;
  status.value = q.value = "";
}
watch([ai, session, () => state.scope], clearChat, { flush: "sync" });
async function ask(review = false) {
  const text = q.value.trim();
  if (!text || thinking.value) return;
  asked.value = question(text, date.value);
  const a = result.value;
  status.value = t("本地分析", "Local analysis");
  if (ai.value === "off") return;
  if (!session.value || !online.value) {
    status.value += t(" · 离线或未登录", " · Offline or signed out");
    return;
  }
  const prompt = publicQuestion(text);
  if (!prompt) {
    status.value += t(
      " · 未发送。请去掉个人信息、数字和特殊符号。",
      " · Not sent. Remove private details, numbers and symbols.",
    );
    return;
  }
  const consent = ai.value === "summary";
  const rows = review ? analysis.value : a ? [a] : [];
  if (consent && rows.length && !rows.some((r) => r.now.count)) {
    status.value += t(
      " · 所选时段无记录，未发送。",
      " · No records in this period. Not sent.",
    );
    return;
  }
  const previous = history.value;
  thinking.value = true;
  try {
    const r = await api("ai", {
      provider: "cloudflare",
      question: prompt,
      history: previous,
      consent,
      ...(consent && rows.length
        ? { summary: rows.filter((r) => r.now.count).map(trend) }
        : {}),
    });
    if (previous !== history.value) return;
    if (r.mode !== "cloudflare" || !r.answer) throw Error(r.reason);
    history.value = [...previous, { question: prompt, answer: r.answer }].slice(
      -3,
    );
    q.value = "";
    status.value =
      consent && rows.length
        ? t("AI · 仅分享趋势", "AI · Trends shared")
        : t("AI · 未附加统计", "AI · No statistics attached");
  } catch (e) {
    if (previous !== history.value) return;
    status.value =
      t("已回退本地分析 · ", "Local fallback · ") +
      (["429", "quota"].includes(e.message)
        ? t("限流或额度用尽", "Rate or quota limit")
        : e.name === "AbortError" || e.message === "timeout"
          ? t("请求超时", "Timed out")
          : t("云端回答不可用", "Cloud answer unavailable"));
  } finally {
    thinking.value = false;
  }
}
function reviewPeriod() {
  q.value =
    n.value === 1
      ? t("请复盘今天的健康趋势。", "Review today's health trends.")
      : t("请复盘最近一周的健康趋势。", "Review this week's health trends.");
  ask(true);
}
function addEvent() {
  if (!activity.value || eventDay.value > today.value) return;
  state.events.unshift({
    id: crypto.randomUUID(),
    name: activity.value,
    day: eventDay.value,
    k: metric.value,
  });
  activity.value = "";
}
</script>
<template>
  <article class="card insight">
    <h2><Sparkles />{{ t("问问你的健康记录", "Ask about your data") }}</h2>
    <div v-if="session">
      <small>{{
        t(
          "Cloudflare 接收问题与最近三轮对话，授权复盘另附趋势。请勿输入身份信息、密钥或测量值。",
          "Cloudflare receives your question and up to three prior turns. Reviews add anonymous trends. Do not enter identifying details, keys or measurements.",
        )
      }}</small>
      <div class="segment">
        <button
          v-for="(names, mode) in modes"
          :key="mode"
          :aria-pressed="ai === mode"
          :disabled="thinking"
          @click="setAI(mode)"
        >
          {{ t(...names) }}
        </button>
      </div>
    </div>
    <a
      v-else-if="server && !secure && !local"
      :href="server + '/TodayHealth-AI/#agent'"
      target="_blank"
      rel="noopener noreferrer"
      >{{ t("在专用站点打开 AI 对话", "Open private AI chat") }}</a
    >
    <form v-else-if="secure" @submit.prevent="login">
      <small>{{
        t(
          "在电脑运行「生成登录码.cmd」。登录会恢复已同步记录，不会开启 AI 或配对设备。",
          "Run the login-code launcher. Signing in restores synced data without enabling AI or pairing a device.",
        )
      }}</small>
      <div class="row">
        <input
          type="password"
          autocomplete="off"
          required
          v-model="code"
          maxlength="64"
          :placeholder="
            t('一次性登录码或个人密钥', 'One-time code or personal key')
          "
          aria-label="Login key"
        />
        <button class="primary" :disabled="busy || !online">
          {{ t("登录", "Sign in") }}
        </button>
      </div>
    </form>
    <div aria-live="polite" style="overflow-wrap: anywhere">
      <div class="answer" v-for="(turn, i) in history" :key="i">
        <strong>{{ turn.question }}</strong>
        <p style="white-space: pre-wrap">{{ turn.answer }}</p>
      </div>
    </div>
    <button v-if="history.length" :disabled="thinking" @click="clearChat">
      {{ t("清空对话", "Clear chat") }}
    </button>
    <form class="row" @submit.prevent="ask()">
      <input
        required
        maxlength="140"
        :disabled="thinking"
        v-model="q"
        :placeholder="
          t('最近一周我的睡眠怎么样？', 'How was my sleep this week?')
        "
        aria-label="Question"
      /><button class="primary" :disabled="thinking" aria-label="Ask">
        <Send />
      </button>
    </form>
    <div class="row wrap">
      <button
        v-for="s in [
          t('最近一周我的睡眠怎么样？', 'How was my sleep this week?'),
          t(
            '我的 HRV 相比过去 30 天变化了多少？',
            'My HRV vs the past 30 days?',
          ),
        ]"
        :key="s"
        class="chip"
        :disabled="thinking"
        @click="
          q = s;
          ask();
        "
      >
        {{ s }}
      </button>
    </div>
    <div v-if="result" class="answer">
      <strong>{{ label(result.k) }} · {{ describe(result) }}</strong>
      <p>
        {{ result.now.from }} — {{ result.now.to }} <br />{{
          t("基线", "Baseline")
        }}
        {{ result.base.from }} — {{ result.base.to }} ·
        {{ fmt(result.base.avg) }} {{ unit(result.k) }} ({{
          result.base.count
        }}/{{ result.base.n }}) ·
        {{
          result.adequate
            ? t("覆盖充分", "Sufficient")
            : t("数据有限", "Limited")
        }}
      </p>
    </div>
    <p v-else-if="asked && ai === 'off'">
      {{
        t(
          "请指定要查的指标，例如步数、体重、睡眠或 HRV。",
          "Name a metric such as steps, weight, sleep or HRV.",
        )
      }}
    </p>
    <small role="status">{{
      thinking
        ? t("解释中…", "Explaining…")
        : status ||
          t(
            "默认在本机计算，支持日、周、30 天和 90 天。",
            "Local statistics for days, weeks, 30 or 90 days.",
          )
    }}</small>
  </article>
  <section class="topgrid section">
    <article class="card">
      <div class="spread wrap">
        <h2>{{ t("健康复盘", "Review") }}</h2>
        <div class="segment">
          <button
            v-for="i in [1, 7]"
            :key="i"
            @click="n = i"
            :aria-pressed="i === n"
          >
            {{ i === 1 ? t("每日", "Daily") : t("每周", "Weekly") }}
          </button>
        </div>
      </div>
      <p>
        {{ shift(date, 1 - n) }} — {{ date }} ·
        {{
          t("与此前 30 天的有效日均值比较", "Compared with prior 30-day mean")
        }}
      </p>
      <button
        v-if="ai === 'summary'"
        class="primary"
        :disabled="thinking"
        @click="reviewPeriod"
      >
        {{
          n === 1
            ? t("AI 解读今日", "AI daily review")
            : t("AI 解读本周", "AI weekly review")
        }}
      </button>
      <button
        v-for="a in analysis"
        :key="a.k"
        class="entry grow"
        @click="emit('go', 2, a.k)"
      >
        <div>
          {{ label(a.k)
          }}<small
            >{{ describe(a) }} · {{ t("基线", "Base") }}
            {{ fmt(a.base.avg) }} ({{ a.base.count }}/30)</small
          >
        </div>
        <ArrowUpRight />
      </button>
      <p>
        {{
          t(
            "下一步可在相同条件下记录",
            "Next, use consistent conditions to log",
          )
        }}
        {{ label(next) }}{{ t("。", ". ")
        }}{{
          analysis[0].delta < 0
            ? t(
                "睡眠均值较低，可尝试固定就寝时间并继续观察。",
                "Sleep mean is lower. Try a consistent bedtime and observe.",
              )
            : t(
                "记录休息和活动安排，周末可一起回看。",
                "Log your rest and activity schedule for the next review.",
              )
        }}
      </p>
    </article>
    <article class="card">
      <h2><FlaskConical />{{ t("个人实验", "Personal experiments") }}</h2>
      <p>
        {{
          t(
            "对比事件前后各 3 个日历日，跳过事件当天及缺失记录。",
            "Compare 3 calendar days before and after. Exclude the event day and gaps.",
          )
        }}
      </p>
      <form @submit.prevent="addEvent">
        <input
          v-model.trim="activity"
          required
          maxlength="60"
          :placeholder="t('例如，下午喝咖啡', 'e.g. afternoon coffee')"
          aria-label="Event"
        />
        <div class="grid2">
          <input
            type="date"
            required
            aria-label="Event date"
            min="1900-01-05"
            :max="today"
            v-model="eventDay"
          /><select v-model="metric" aria-label="Metric">
            <option v-for="(_, k) in fields" :key="k" :value="k">
              {{ label(k) }}
            </option>
          </select>
        </div>
        <button class="primary wide">{{ t("记录事件", "Save event") }}</button>
      </form>
      <div class="entry" v-for="a in experiments" :key="a.id">
        <div>
          {{ a.name }} · {{ a.day
          }}<small
            >{{ label(a.k) }} · {{ fmt(a.before.avg) }} ({{ a.before.count }}/3)
            → {{ fmt(a.after.avg) }} ({{ a.after.count }}/3)<br />Δ
            {{ diff(a.delta) }} {{ unit(a.k) }}</small
          >
        </div>
        <button
          aria-label="Delete event"
          @click="state.events = state.events.filter((x) => x.id !== a.id)"
        >
          <Trash2 />
        </button>
      </div>
      <p>
        {{
          t(
            "仅为描述统计。观察到的关联不能证明因果，结果不用于诊断或用药。",
            "Descriptive only. Associations do not establish cause or guide diagnosis or medication.",
          )
        }}
      </p>
    </article>
  </section>
</template>
