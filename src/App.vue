<script setup>
import { computed, ref } from "vue";
import {
  LayoutDashboard,
  Utensils,
  ChartSpline,
  Sparkles,
  Settings,
  ChevronRight,
  ChevronLeft,
  Plus,
  X,
  CloudOff,
  RefreshCw,
  CalendarDays,
} from "lucide-vue-next";
import {
  state,
  t,
  ready,
  online,
  fault,
  notice,
  date,
  today,
  cal,
  busy,
  session,
  action,
  toast,
  persisted,
} from "./store.js";
import { keys, measure, fields, shift, validDay } from "./metrics.js";
import { label, unit } from "./store.js";
import Dashboard from "./Dashboard.vue";
import Nutrition from "./Nutrition.vue";
import Trends from "./Trends.vue";
import Agent from "./Agent.vue";
import SettingsPage from "./Settings.vue";
const pages = [Dashboard, Nutrition, Trends, Agent, SettingsPage];
const nav = [
  ["今日健康", "Today", LayoutDashboard],
  ["营养管理", "Nutrition", Utensils],
  ["健康趋势", "Trends", ChartSpline],
  ["健康智能体", "Health Agent", Sparkles],
  ["设置与隐私", "Settings", Settings],
];
const routes = ["today", "nutrition", "trends", "agent", "settings"];
const current = ref(0),
  modal = ref(),
  metric = ref("steps"),
  val = ref(""),
  when = ref(""),
  focusMetric = ref("sleep");
function route() {
  current.value = Math.max(0, routes.indexOf(location.hash.slice(1)));
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
function go(i, k) {
  if (k) focusMetric.value = k;
  location.hash = routes[i];
}
function add(k = "steps") {
  metric.value = k;
  when.value = date.value;
  val.value = "";
  modal.value.showModal();
}
async function record() {
  try {
    const k = metric.value,
      d = when.value;
    if (!validDay(d) || d > today.value) throw Error();
    const v = measure(k, val.value, fields[k][2]);
    const id = d + "/" + k;
    state.records = state.records.filter((r) => r.id !== id);
    state.records.push({
      id,
      k,
      day: d,
      v,
      source: "manual",
      mode: "day",
      ts: Date.now(),
    });
    date.value = d;
    if (!(await persisted())) {
      toast(t("保存失败，请导出后刷新", "Save failed. Export and reload"));
      return;
    }
    modal.value.close();
    toast(t("记录已保存", "Entry saved"));
  } catch {
    toast(t("请检查日期、数值范围或单位", "Check date, value and units"));
  }
}
const syncText = computed(() =>
  busy.value
    ? t("同步中…", "Syncing…")
    : state.sync === "error"
      ? t("同步失败 · 重试", "Sync failed · Retry")
      : state.last
        ? t("上次检查 ", "Checked ") + new Date(state.last).toLocaleString()
        : t("仅此设备", "On this device"),
);
</script>
<template>
  <div class="loading" v-if="!ready">
    {{
      fault
        ? t(
            "无法访问本机存储，请允许网站存储并重新加载",
            "Storage unavailable. Allow site storage and reload.",
          )
        : t("正在读取本机记录…", "Loading local entries…")
    }}
  </div>
  <template v-else>
    <aside>
      <a class="brand" href="#today"
        ><img src="/mark.svg" alt="" />TodayHealth <b>AI</b></a
      >
      <nav>
        <a
          v-for="([zh, eng, icon], i) in nav"
          :key="i"
          :href="'#' + routes[i]"
          :aria-current="current === i ? 'page' : undefined"
          ><component :is="icon" />{{ t(zh, eng) }}</a
        >
      </nav>
      <div class="private">
        <img src="/legacy.png" width="20" height="20" alt="" />
        {{ t("本地优先", "Local first")
        }}<small>{{
          t("你的记录保存在此浏览器", "Records stay in this browser")
        }}</small>
      </div>
    </aside>
    <main>
      <header>
        <div>
          <div class="mobile brand">
            <img src="/mark.svg" alt="" />TodayHealth <b>AI</b>
          </div>
          <h1>{{ t(...nav[current]) }}</h1>
        </div>
        <div class="actions" v-if="current !== 4">
          <div class="datebar">
            <button
              :aria-label="t('前一天', 'Previous day')"
              @click="date = shift(date, -1)"
            >
              <ChevronLeft />
            </button>
            <label
              ><CalendarDays />{{
                date === today ? t("今天 · ", "Today · ") : ""
              }}{{ cal(date)
              }}<input
                type="date"
                :value="date"
                :max="today"
                min="1900-01-01"
                @change="
                  (e) => {
                    if (validDay(e.target.value) && e.target.value <= today)
                      date = e.target.value;
                  }
                "
                :aria-label="t('日期', 'Date')"
            /></label>
            <button
              :disabled="date >= today"
              :aria-label="t('后一天', 'Next day')"
              @click="date = shift(date, 1)"
            >
              <ChevronRight />
            </button>
          </div>
          <button class="primary" @click="add()" data-test="record">
            <Plus />{{ t("记录", "Record") }}
          </button>
        </div>
      </header>
      <div role="alert" v-if="fault" class="warning">
        {{
          t(
            "保存失败或其他标签页更新了数据，请导出后刷新。",
            "Save failed or another tab changed the data. Export before reloading.",
          )
        }}
      </div>
      <div v-if="!online" class="warning">
        <CloudOff />{{
          t(
            "当前离线，可继续在本机记录",
            "Offline. Local entries are available.",
          )
        }}
      </div>
      <component
        :is="pages[current]"
        @go="go"
        @add="add"
        :initial="focusMetric"
      />
      <footer>
        <button @click="session ? action('pull') : go(4)" :disabled="busy">
          <RefreshCw />{{ syncText }}
        </button>
        <span>TodayHealth AI · 1.1</span>
      </footer>
    </main>
    <dialog ref="modal">
      <form @submit.prevent="record">
        <div class="spread">
          <h2>{{ t("添加健康记录", "Health entry") }}</h2>
          <button type="button" aria-label="Close" @click="modal.close()">
            <X />
          </button>
        </div>
        <label
          >{{ t("日期", "Date")
          }}<input
            type="date"
            required
            v-model="when"
            :max="today"
            min="1900-01-01"
        /></label>
        <label
          >{{ t("指标", "Metric")
          }}<select v-model="metric" @change="val = ''">
            <option v-for="k in keys" :value="k" :key="k">
              {{ label(k) }}
            </option>
          </select></label
        >
        <label
          >{{ label(metric) }} · {{ unit(metric)
          }}<input
            required
            type="number"
            inputmode="decimal"
            v-model="val"
            :step="metric === 'steps' ? 1 : 'any'"
            min="0"
            :max="fields[metric][3]"
        /></label>
        <p>
          {{
            t(
              "手动数值替换同日手动记录，优先于同步值。删除后恢复同步值。",
              "One manual value per day overrides synced data until removed.",
            )
          }}
        </p>
        <button class="primary wide">{{ t("保存记录", "Save entry") }}</button>
        <div role="status">{{ notice }}</div>
      </form>
    </dialog>
  </template>
  <div v-if="notice" class="toast" role="status">{{ notice }}</div>
</template>
