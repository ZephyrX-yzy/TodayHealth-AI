<script setup>
import { computed, ref } from "vue";
import {
  Footprints,
  HeartPulse,
  Moon,
  Activity,
  Scale,
  Flame,
  ChevronRight,
  Sparkles,
  RefreshCw,
  Watch,
  ArrowUpRight,
  Timer,
} from "lucide-vue-next";
import {
  state,
  t,
  label,
  unit,
  day,
  days,
  date,
  fmt,
  diff,
  progress,
  goal,
  report,
  session,
  action,
  busy,
} from "./store.js";
import { range, shift } from "./metrics.js";
import Chart from "./Chart.vue";
import Landscape from "./Landscape.vue";
const emit = defineEmits(["go", "add"]);
const cards = [
  ["sleep", Moon, "#7564e4"],
  ["pulse", HeartPulse, "#ea5377"],
  ["hrv", Activity, "#208ad4"],
  ["weight", Scale, "#e08a34"],
];
const dates = computed(() => range(shift(date.value, -6), date.value));
const yesterday = (k) => {
  const old = days.value[shift(date.value, -1)]?.v[k],
    v = day.value.v[k];
  return old != null && v != null ? diff(v - old) : "—";
};
const trend = ref("steps");
const receipt = computed(() =>
  state.logs.find((x) => ["received", "invalid"].includes(x.event)),
);
const pct = computed(() =>
  day.value.v.total
    ? Math.min(100, (100 * day.value.v.active) / day.value.v.total)
    : 0,
);
</script>
<template>
  <section class="topgrid">
    <article class="hero">
      <Landscape />
      <div class="heroBody">
        <div class="row"><Footprints />{{ t("每日步数", "Daily steps") }}</div>
        <div class="big">
          {{ fmt(day.v.steps) }} <small>{{ unit("steps") }}</small>
        </div>
        <button v-if="!goal.steps" class="heroBtn" @click="emit('go', 4)">
          {{ t("设置步数目标", "Set a step goal") }}<ChevronRight />
        </button>
        <template v-else
          ><div class="track">
            <i
              :style="{ width: Math.min(progress('steps') || 0, 100) + '%' }"
            />
          </div>
          <span
            >{{ t("目标", "Goal") }} {{ fmt(goal.steps) }}　{{
              fmt(progress("steps"))
            }}%</span
          ></template
        >
        <div class="herostats">
          <div
            v-for="[k, ic] in [
              ['active', Flame],
              ['exercise', Timer],
            ]"
            :key="k"
          >
            <small><component :is="ic" />{{ label(k) }}</small
            ><b
              >{{ fmt(day.v[k]) }} <small>{{ unit(k) }}</small></b
            >
          </div>
        </div>
      </div>
    </article>
    <article class="card energy">
      <div class="spread">
        <h2><Flame class="orange" />{{ t("能量平衡", "Energy balance") }}</h2>
        <button @click="emit('go', 1)" :aria-label="t('记录饮食', 'Log meal')">
          <ArrowUpRight />
        </button>
      </div>
      <div class="energyBody">
        <div
          class="ring"
          :style="{
            background: day.v.total
              ? 'conic-gradient(#f69949 ' + pct + '%,var(--accent) 0)'
              : 'var(--line)',
          }"
        >
          <div>
            <small>{{ label("total") }}</small
            ><strong>{{ fmt(day.v.total) }}</strong
            ><small>kcal</small>
          </div>
        </div>
        <div class="legend">
          <div v-for="(k, i) in ['rest', 'active', 'kcal', 'balance']" :key="k">
            <span
              ><i
                :style="{
                  background: [
                    'var(--accent)',
                    '#f69949',
                    '#6f83df',
                    'var(--muted)',
                  ][i],
                }"
              />{{ label(k) }}</span
            ><b>{{ fmt(day.v[k]) }}{{ day.partial[k] ? "*" : "" }}</b>
          </div>
        </div>
      </div>
      <small>{{
        t(
          "同源静息 + 活动 = 总消耗，摄入 − 总消耗 = 平衡",
          "Same-source rest + active = expenditure. Intake minus expenditure = balance.",
        )
      }}</small>
    </article>
  </section>
  <div class="spread heading">
    <h2>{{ t("健康概览", "Health overview") }}</h2>
    <button class="link" @click="emit('go', 2)">
      {{ t("查看全部", "View all") }}<ChevronRight />
    </button>
  </div>
  <section class="grid4">
    <button
      v-for="[k, ic, c] in cards"
      :key="k"
      class="card metric"
      :style="{ '--tone': c }"
      @click="day.v[k] == null ? emit('add', k) : emit('go', 2, k)"
    >
      <div class="row">
        <i class="badge"><component :is="ic" /></i>{{ label(k)
        }}<ChevronRight class="right" />
      </div>
      <div class="number">
        {{ fmt(day.v[k]) }} <small>{{ unit(k) }}</small>
      </div>
      <div class="spread">
        <small>{{
          day.v[k] == null
            ? t("点击记录", "Log now")
            : t("较昨日 ", "Yesterday ") + yesterday(k)
        }}</small
        ><Chart mini :k="k" :dates="dates" />
      </div>
    </button>
  </section>
  <section class="topgrid lower">
    <article class="card">
      <div class="spread">
        <h2>{{ t("七日趋势", "Last 7 days") }}</h2>
        <select v-model="trend" aria-label="Trend">
          <option
            v-for="k in [
              'steps',
              'sleep',
              'pulse',
              'heart',
              'hrv',
              'weight',
              'active',
              'exercise',
              'vo2',
              'kcal',
              'total',
            ]"
            :value="k"
            :key="k"
          >
            {{ label(k) }}
          </option>
        </select>
      </div>
      <div class="row">
        <b class="number">{{ fmt(report(trend, 7).now.avg) }}</b
        ><small
          >{{ unit(trend) }} · {{ t("日均", "daily mean") }}　{{
            t("前 30 天基线", "Prior 30d")
          }}
          {{ fmt(report(trend, 7).base.avg) }} ({{
            report(trend, 7).base.count
          }}/30)</small
        >
      </div>
      <Chart :k="trend" :dates="dates" />
    </article>
    <div class="stack">
      <button class="card insight" @click="emit('go', 3)">
        <h2>
          <Sparkles />{{ t("健康智能体", "Health Agent")
          }}<ChevronRight class="right" />
        </h2>
        <p>
          {{
            report("sleep", 7).now.count
              ? t(
                  "过去七天的睡眠日均为 ",
                  "Mean sleep over the past week was ",
                ) +
                fmt(report("sleep", 7).now.avg) +
                " h · " +
                report("sleep", 7).now.count +
                "/7"
              : t(
                  "记录睡眠后，可在这里查看七日均值和个人基线。",
                  "Log sleep to start comparing weekly averages with your baseline.",
                )
          }}
        </p>
        <strong>{{ t("查看本地分析", "Explore insights") }} →</strong>
      </button>
      <article class="card connect">
        <div class="spread">
          <h2><Watch />{{ t("Apple 健康", "Apple Health") }}</h2>
          <button
            class="link"
            :disabled="busy"
            @click="session ? action('pull') : emit('go', 4)"
          >
            <RefreshCw />{{ session ? t("同步", "Sync") : t("设置", "Set up") }}
          </button>
        </div>
        <small>{{
          busy
            ? t("正在同步…", "Syncing…")
            : state.sync === "error"
              ? t("检查失败，请重试", "Check failed. Retry.")
              : receipt
                ? (receipt.event === "invalid"
                    ? t("接收失败", "Rejected")
                    : t("已接收", "Received")) +
                  " · " +
                  new Date(receipt.time).toLocaleString()
                : t("尚未收到快捷指令数据", "No Shortcut data received")
        }}</small>
        <small v-if="state.last"
          >{{ t("上次拉取", "Last pull") }} ·
          {{ new Date(state.last).toLocaleString() }}</small
        >
      </article>
    </div>
  </section>
  <p v-if="!Object.keys(days).length" class="hint">
    {{
      t(
        "首次使用可点「记录」添加数据。本机记录未加密，共用设备请在设置中清除。",
        "Start with Record. Local storage is unencrypted. Clear it in Settings on shared devices.",
      )
    }}
  </p>
</template>
