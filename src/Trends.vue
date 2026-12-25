<script setup>
import { ref, computed } from "vue";
import { Download, Trash2 } from "lucide-vue-next";
import {
  state,
  t,
  label,
  unit,
  fmt,
  diff,
  days,
  date,
  today,
  exportData,
} from "./store.js";
import { fields, shift, range, compare } from "./metrics.js";
import Chart from "./Chart.vue";
const p = defineProps({ initial: String });
const metric = ref(p.initial),
  period = ref(7),
  begin = ref(shift(date.value, -29)),
  finish = ref(date.value),
  all = ref(false),
  limit = ref(30);
const dates = computed(() =>
  period.value
    ? range(shift(date.value, 1 - period.value), date.value)
    : range(begin.value, finish.value),
);
const report = computed(() =>
  dates.value.length
    ? compare(days.value, metric.value, dates.value[0], dates.value.at(-1))
    : null,
);
const rows = computed(() =>
  [...state.records, ...Object.values(state.cloud), ...state.meals]
    .filter(
      (r) =>
        r.day >= dates.value[0] &&
        r.day <= dates.value.at(-1) &&
        (all.value ||
          r.k === metric.value ||
          (r.food &&
            (r.food[metric.value] != null || metric.value === "balance")) ||
          (["total", "balance"].includes(metric.value) &&
            ["active", "rest"].includes(r.k))),
    )
    .sort((a, b) => b.day.localeCompare(a.day) || b.ts - a.ts),
);
function remove(r) {
  if (confirm(t("删除此本机记录？", "Delete this local record?"))) {
    const key = r.food ? "meals" : "records";
    state[key] = state[key].filter((x) => r.id !== x.id);
  }
}
</script>
<template>
  <article class="card">
    <div class="spread wrap">
      <select aria-label="Metric" v-model="metric">
        <option v-for="(_, k) in fields" :value="k" :key="k">
          {{ label(k) }}
        </option>
      </select>
      <div class="segment">
        <button
          v-for="n in [7, 30, 90, 0]"
          :key="n"
          :aria-pressed="period === n"
          @click="period = n"
        >
          {{ n ? n + t(" 天", "d") : t("自定义", "Custom") }}
        </button>
      </div>
    </div>
    <div v-if="!period" class="row wrap">
      <input
        aria-label="Start"
        type="date"
        v-model="begin"
        :max="finish"
      /><input
        aria-label="End"
        type="date"
        v-model="finish"
        :min="begin"
        :max="today"
      />
    </div>
    <template v-if="report">
      <h2 class="section">
        {{ label(metric) }} · {{ fmt(report.now.avg) }} {{ unit(metric) }}
      </h2>
      <Chart :k="metric" :dates="dates" />
      <div class="grid4">
        <div
          v-for="[name, val] in [
            [
              t('有效天数', 'Valid days'),
              report.now.count + ' / ' + report.now.n,
            ],
            [t('前 30 天均值', 'Prior 30d mean'), fmt(report.base.avg)],
            [t('差值', 'Difference'), diff(report.delta)],
            [
              t('相对变化', 'Change'),
              report.percent == null ? '—' : diff(report.percent) + '%',
            ],
          ]"
          :key="name"
        >
          <small>{{ name }}</small>
          <h2>{{ val }}</h2>
        </div>
      </div>
      <p>
        {{ report.base.from }} — {{ report.base.to }} ·
        {{ report.base.count }}/30 ·
        {{
          report.adequate
            ? t("覆盖充分", "Sufficient coverage")
            : t("样本有限", "Limited data")
        }}
        ·
        {{
          t(
            "按有记录的日期求均值，跳过缺失与营养不完整日。两个区间均覆盖至少 70% 才视为充分。",
            "Daily means exclude missing or partial entries. Both windows require 70% coverage.",
          )
        }}
      </p>
    </template>
    <p v-else>{{ t("请检查日期", "Check range") }}</p>
  </article>
  <article class="card section">
    <div class="spread">
      <h2>{{ t("原始记录", "Raw entries") }}</h2>
      <button class="link" @click="exportData">
        <Download />{{ t("导出全部", "Export all") }}
      </button>
    </div>
    <label class="check"
      ><input type="checkbox" v-model="all" />{{
        t("此时间范围内全部指标", "All metrics within range")
      }}</label
    >
    <p v-if="!rows.length">{{ t("没有匹配记录", "No matches") }}</p>
    <div class="entry" v-for="r in rows.slice(0, limit)" :key="r.id">
      <div>
        {{ r.food ? r.food.name : label(r.k) }}
        <b
          >{{ fmt(r.food ? r.amount : r.v) }}
          {{ r.food ? r.food.unit : unit(r.k) }}</b
        ><small
          >{{ r.day }} · {{ r.source || r.food.source }} {{ r.type || "" }}
          {{ r.at }} {{ r.end }}</small
        >
      </div>
      <button
        v-if="r.food || r.source === 'manual'"
        @click="remove(r)"
        :aria-label="t('删除', 'Delete')"
      >
        <Trash2 />
      </button>
    </div>
    <button v-if="rows.length > limit" @click="limit += 50">
      {{ t("加载更多", "More") }}
    </button>
  </article>
</template>
