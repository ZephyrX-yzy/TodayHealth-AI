<script setup>
import { computed, ref } from "vue";
import { fmt, label, unit, days, t } from "./store.js";
const p = defineProps({ dates: Array, k: String, mini: Boolean });
const hover = ref(null);
const list = computed(() =>
  p.dates.map((d) =>
    days.value[d]?.partial[p.k] ? null : days.value[d]?.v[p.k],
  ),
);
const values = computed(() => list.value.filter(Number.isFinite));
const bounds = computed(() => [
  Math.min(...values.value),
  Math.max(...values.value),
]);
const points = computed(() =>
  list.value.map((v, i) => {
    const [lo, hi] = bounds.value;
    return v == null
      ? null
      : {
          x:
            3 +
            (list.value.length === 1
              ? 197
              : (394 * i) / (list.value.length - 1)),
          y: hi === lo ? 56 : 96 - (80 * (v - lo)) / (hi - lo),
        };
  }),
);
const lines = computed(() =>
  points.value
    .map((a) => (a ? a.x + "," + a.y : "|"))
    .join(" ")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean),
);
function select(e) {
  const b = e.currentTarget.getBoundingClientRect();
  hover.value = Math.round(
    ((e.clientX - b.left) / b.width) * (list.value.length - 1),
  );
}
</script>
<template>
  <div
    :class="mini ? 'spark' : 'plot'"
    @pointermove="select"
    @pointerdown="select"
    @pointerleave="hover = null"
  >
    <div v-if="!mini" class="spread fine">
      <span>{{ values.length ? fmt(bounds[1]) + " " + unit(k) : "" }}</span
      ><b v-if="hover != null">{{ dates[hover] }}　{{ fmt(list[hover]) }}</b>
    </div>
    <svg
      viewBox="0 0 400 112"
      preserveAspectRatio="none"
      role="img"
      :aria-label="label(k) + ' ' + list.map(fmt).join(' / ')"
    >
      <path
        v-if="!mini"
        d="M0 16H400M0 56H400M0 96H400"
        stroke="currentColor"
        opacity=".16"
        stroke-dasharray="4 4"
      />
      <path
        v-else-if="!values.length"
        d="M0 66H400"
        stroke="currentColor"
        stroke-dasharray="12 10"
        opacity=".4"
        stroke-width="4"
      />
      <polyline
        v-for="l in lines"
        :key="l"
        :points="l"
        stroke="currentColor"
        fill="none"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
        :stroke-width="mini ? 2 : 3"
      />
      <template v-for="(a, i) in points" :key="i">
        <circle
          v-if="
            a &&
            (!points[i - 1] ||
              !points[i + 1] ||
              hover === i ||
              dates.length < 32)
          "
          :cx="a.x"
          :cy="a.y"
          r="0.1"
          stroke="currentColor"
          :stroke-width="hover === i ? 9 : mini ? 4 : 6"
          vector-effect="non-scaling-stroke"
        />
      </template>
    </svg>
    <span v-if="!mini && !values.length" class="empty">{{
      t("所选日期暂无完整记录", "No complete entries in this range")
    }}</span>
    <div class="spread fine" v-if="!mini">
      <span
        v-for="d in dates.filter(
          (d, i) =>
            i === 0 ||
            i === dates.length - 1 ||
            (dates.length > 4 && i % Math.ceil((dates.length - 1) / 4) === 0),
        )"
        :key="d"
        >{{ d.slice(5).replace("-", "/") }}</span
      >
    </div>
  </div>
</template>
