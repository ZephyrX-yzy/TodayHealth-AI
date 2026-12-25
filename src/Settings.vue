<script setup>
import AppleLink from "./AppleLink.vue";
import { ref } from "vue";
import {
  SlidersHorizontal,
  ShieldCheck,
  Target,
  Download,
  Sparkles,
} from "lucide-vue-next";
import {
  state,
  t,
  goal,
  label,
  fmt,
  unit,
  session,
  busy,
  ai,
  exportData,
  clearLocal,
  toast,
} from "./store.js";
const selected = ref("off");
const profile = ref(JSON.parse(JSON.stringify(state.profile)));
function save() {
  state.profile = JSON.parse(JSON.stringify(profile.value));
  toast(t("目标已更新", "Goals updated"));
}
function wipe() {
  if (
    confirm(
      t(
        "清除本浏览器的全部记录和设置？云端数据与配对需另行删除。",
        "Clear all browser data? Cloud records and pairing require separate deletion.",
      ),
    )
  ) {
    clearLocal();
  }
}
function setAI() {
  if (
    selected.value === "off" ||
    confirm(
      t(
        "允许发送变化方向和覆盖情况给 ",
        "Allow trend direction and coverage to be sent to ",
      ) +
        selected.value +
        "?",
    )
  )
    ai.value = selected.value;
}
</script>
<template>
  <AppleLink />
  <section class="grid2 settings">
    <div class="stack">
      <article class="card">
        <h2><SlidersHorizontal />{{ t("偏好", "Preferences") }}</h2>
        <div class="grid2">
          <label
            >{{ t("语言", "Language")
            }}<select aria-label="Language" v-model="state.lang">
              <option :value="0">简体中文</option>
              <option :value="1">English</option>
            </select></label
          >
          <label
            >{{ t("外观", "Theme")
            }}<select v-model="state.theme" aria-label="Theme">
              <option value="auto">{{ t("跟随系统", "System") }}</option>
              <option value="light">{{ t("浅色", "Light") }}</option>
              <option value="dark">{{ t("深色", "Dark") }}</option>
            </select></label
          >
        </div>
      </article>
      <article class="card">
        <h2><Target />{{ t("健康目标", "Goals") }}</h2>
        <form @submit.prevent="save">
          <label class="check"
            ><input type="checkbox" v-model="profile.safe" />{{
              t(
                "我是 19–78 岁健康成人，非孕哺期，适用能量估算",
                "Healthy adult, age 19–78, not pregnant or nursing. Enable estimate.",
              )
            }}</label
          >
          <template v-if="profile.safe">
            <div class="grid2">
              <label
                >{{ t("年龄", "Age")
                }}<input
                  required
                  type="number"
                  min="19"
                  max="78"
                  v-model="profile.age"
              /></label>
              <label
                >{{ t("公式参数", "Equation")
                }}<select required v-model="profile.sex">
                  <option value="男">{{ t("男", "Male") }} +5</option>
                  <option value="女">{{ t("女", "Female") }} −161</option>
                </select></label
              >
              <label
                >{{ t("身高", "Height") }} cm<input
                  required
                  type="number"
                  min="120"
                  max="230"
                  step=".1"
                  v-model="profile.height"
              /></label>
              <label
                >{{ t("初始体重", "Initial weight") }} kg<input
                  required
                  type="number"
                  min="25"
                  max="400"
                  step=".1"
                  v-model="profile.weight"
              /></label>
              <label
                >{{ t("活动系数", "Activity")
                }}<select v-model="profile.pal">
                  <option
                    v-for="(v, i) in [1.2, 1.375, 1.55, 1.725, 1.9]"
                    :key="i"
                    :value="v"
                  >
                    {{
                      t(
                        ["久坐", "轻度", "中等", "较高", "极高"][i],
                        ["Low", "Light", "Moderate", "High", "Very high"][i],
                      )
                    }}
                    × {{ v }}
                  </option>
                </select></label
              >
              <label
                >{{ t("目标", "Plan")
                }}<select v-model="profile.mode">
                  <option value="维持">{{ t("维持", "Maintain") }}</option>
                  <option value="减脂">{{ t("减脂", "Cut") }} −5%</option>
                  <option value="增肌">{{ t("增肌", "Gain") }} +5%</option>
                </select></label
              >
            </div>
            <p>
              Mifflin–St Jeor ·
              {{
                t(
                  "优先采用最新体重。估算静息 / 维持 / 目标",
                  "Latest weight preferred. Rest / maintenance / goal",
                )
              }}<br />{{ fmt(goal.ree) }} / {{ fmt(goal.total) }} /
              {{ fmt(goal.kcal) }} kcal
            </p>
            <small v-if="!goal.total || goal.block">{{
              t(
                "保存后若超出估算范围，将停用估算或减量。",
                "Estimation or deficit is withheld outside supported ranges.",
              )
            }}</small>
          </template>
          <h3>
            {{
              t(
                "自定义优先，留空使用估算",
                "Overrides · leave blank for estimates",
              )
            }}
          </h3>
          <div class="grid2">
            <label
              v-for="k in [
                'steps',
                'kcal',
                'protein',
                'carb',
                'fat',
                'water',
                'sleep',
                'exercise',
              ]"
              :key="k"
              >{{ label(k) }} · {{ unit(k)
              }}<input
                type="number"
                step="any"
                min=".01"
                max="200000"
                v-model="profile.custom[k]"
            /></label>
          </div>
          <button class="primary wide">
            {{ t("保存目标", "Save goals") }}
          </button>
        </form>
      </article>
    </div>
    <div class="stack">
      <article class="card">
        <h2><Sparkles />{{ t("智能体隐私", "Agent privacy") }}</h2>
        <p>
          {{
            t(
              "本机统计默认开启。外部服务只接收匿名方向和覆盖等级，不发送原文或数值。需服务器核准免费计划，仅本次登录有效。",
              "Local statistics by default. Share only direction and coverage categories, no question or values. Requires verified free plan. Session only.",
            )
          }}
        </p>
        <select :disabled="!session" v-model="selected" aria-label="Provider">
          <option value="off">{{ t("仅本地", "Local only") }}</option>
          <option>cloudflare</option>
          <option>groq</option>
          <option>siliconflow</option>
        </select>
        <button :disabled="!session" @click="setAI">
          {{ t("应用", "Apply") }}
        </button>
        · {{ ai }}
      </article>
      <article class="card">
        <h2><ShieldCheck />{{ t("本机数据", "Local data") }}</h2>
        <p>
          {{
            t(
              "IndexedDB 未加密。同源网站或能打开此浏览器的人可能访问。清除网站数据或系统回收存储可能导致丢失。导出文件请妥善保管。",
              "Unencrypted IndexedDB is accessible to this browser and same-origin sites. Browser eviction may remove records. Protect your export.",
            )
          }}
        </p>
        <button class="link" @click="exportData">
          <Download />{{ t("导出 JSON", "Export JSON") }}</button
        ><button class="danger" @click="wipe" :disabled="busy">
          {{ t("清除本机数据", "Clear local data") }}
        </button>
      </article>
    </div>
  </section>
</template>
