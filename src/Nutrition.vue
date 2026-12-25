<script setup>
import { computed, ref } from "vue";
import {
  Camera,
  Plus,
  Star,
  Trash2,
  Droplets,
  PenLine,
  X,
} from "lucide-vue-next";
import {
  state,
  t,
  fmt,
  unit,
  label,
  day,
  date,
  goal,
  toast,
  persisted,
} from "./store.js";
import { food, nutrients } from "./nutrition.js";
import catalog from "./catalog.js";
import parse from "./label.js";
const meals = [
  ["早餐", "Breakfast"],
  ["午餐", "Lunch"],
  ["晚餐", "Dinner"],
  ["加餐", "Snack"],
];
const query = ref(""),
  tab = ref(0),
  edit = ref(),
  draft = ref({}),
  amount = ref(100),
  meal = ref(0),
  id = ref(),
  water = ref(250),
  error = ref(""),
  ocr = ref(""),
  working = ref(false);
const history = computed(() =>
  Array.from(
    new Map(
      [...state.meals].reverse().map((r) => [r.food.id, r.food]),
    ).values(),
  ),
);
const foods = computed(() => {
  const list = [
    ...new Map([...catalog, ...history.value].map((f) => [f.id, f])).values(),
  ];
  return (
    tab.value === 2
      ? history.value
      : tab.value === 1
        ? list.filter((f) => state.stars.includes(f.id))
        : list
  ).filter((f) =>
    f.name.toLowerCase().includes(query.value.toLowerCase().trim()),
  );
});
function star(f) {
  const i = state.stars.indexOf(f.id);
  if (i >= 0) state.stars.splice(i, 1);
  else state.stars.push(f.id);
}
function open(f = null, entry = null) {
  draft.value = f ? { ...f } : { unit: "g", base: 100 };
  amount.value = entry?.amount || f?.base || 100;
  id.value = entry?.id;
  meal.value = entry?.meal ?? meal.value;
  error.value = ocr.value = "";
  edit.value.showModal();
}
async function save() {
  try {
    const f = food(draft.value);
    if (!(amount.value > 0 && amount.value <= 10000)) throw Error();
    const same =
      draft.value.id &&
      [...catalog, ...history.value].some(
        (a) =>
          a.id === draft.value.id &&
          ["name", "unit", "base", ...Object.keys(nutrients)].every(
            (k) => a[k] === f[k],
          ),
      );
    f.id = same ? draft.value.id : crypto.randomUUID();
    if (!same) f.source = ocr.value ? "OCR · reviewed" : "Manual";
    const row = {
      id: id.value || crypto.randomUUID(),
      day: date.value,
      meal: meal.value,
      food: f,
      amount: amount.value,
      ts: Date.now(),
    };
    const i = state.meals.findIndex((m) => m.id === row.id);
    if (i >= 0) state.meals.splice(i, 1, row);
    else state.meals.push(row);
    if (!(await persisted())) {
      error.value = t(
        "保存失败，请导出后刷新",
        "Storage error. Export and reload.",
      );
      return;
    }
    edit.value.close();
    toast(t("已保存饮食", "Meal saved"));
  } catch {
    error.value = t(
      "请检查名称、份量和至少一项营养值",
      "Check name, quantity and at least one nutrient",
    );
  }
}
function drink() {
  const v = (day.value.v.water || 0) + water.value;
  if (v > 30000 || !(water.value > 0))
    return toast(t("请检查饮水量", "Check quantity"));
  const id = date.value + "/water";
  state.records = state.records.filter((r) => r.id !== id);
  state.records.push({
    id,
    day: date.value,
    source: "manual",
    mode: "day",
    k: "water",
    v,
    ts: Date.now(),
  });
  toast(t("已累计饮水", "Water added"));
}
async function scan(e) {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  working.value = true;
  error.value = "";
  let worker;
  try {
    if (file.size > 15000000) throw Error();
    const { createWorker } = await import("tesseract.js");
    const base = new URL(import.meta.env.BASE_URL + "ocr/", location.href).href;
    worker = await createWorker(["eng", "chi_sim"], 1, {
      langPath: base,
      workerPath: base + "worker.min.js",
      corePath: base,
      workerBlobURL: false,
      cacheMethod: "none",
      errorHandler: () => {},
    });
    const { data } = await worker.recognize(file);
    ocr.value = data.text;
    draft.value = { base: 100, unit: "g", ...parse(ocr.value) };
    error.value = t(
      "仅为候选值，请核对原标签、每份基数及单位。",
      "Draft only. Verify the original label, base and units.",
    );
  } catch {
    error.value = t(
      "无法识别，请检查图片和权限或手动填写。",
      "OCR failed. Check permissions or enter manually.",
    );
  } finally {
    await worker?.terminate();
    working.value = false;
  }
}
</script>
<template>
  <section class="grid4">
    <article
      class="card"
      v-for="k in ['kcal', 'protein', 'carb', 'fat']"
      :key="k"
    >
      <small>{{ label(k) }} · {{ unit(k) }}</small>
      <div class="number">
        {{ fmt(day.v[k]) }}{{ day.partial[k] ? "*" : "" }}
        <small>/ {{ fmt(goal[k]) }}</small>
      </div>
      <progress :value="day.v[k] || 0" v-if="goal[k]" :max="goal[k]" />
    </article>
  </section>
  <p>
    {{
      t(
        "* 部分食品缺少该营养值。目标可在设置中修改。",
        "* Some foods lack this nutrient. Change goals in Settings.",
      )
    }}
  </p>
  <section class="topgrid">
    <article class="card">
      <div class="spread">
        <h2>{{ t("食品库", "Food library") }}</h2>
        <button class="link" @click="open()">
          <Camera />{{ t("标签 / 手填", "Scan / Manual") }}
        </button>
      </div>
      <input
        type="search"
        v-model="query"
        :placeholder="t('搜索食品，例如米饭、香蕉', 'Search foods, e.g. rice')"
        aria-label="Search"
      />
      <div class="segment">
        <button
          v-for="(n, i) in [
            t('全部', 'All'),
            t('常用', 'Stars'),
            t('历史', 'History'),
          ]"
          :key="i"
          :aria-pressed="tab === i"
          @click="tab = i"
        >
          {{ n }}
        </button>
      </div>
      <div class="scroll">
        <div class="entry" v-for="f in foods" :key="f.id">
          <button
            :aria-pressed="state.stars.includes(f.id)"
            aria-label="Star"
            @click="star(f)"
          >
            <Star :fill="state.stars.includes(f.id) ? '#ffbe41' : 'none'" />
          </button>
          <button class="grow" @click="open(f)">
            <div>
              {{ f.name
              }}<small
                >{{ f.base }} {{ f.unit }} · {{ fmt(f.kcal) }} kcal ·
                {{ f.source }}</small
              >
            </div>
            <Plus />
          </button>
        </div>
        <p v-if="!foods.length">
          {{
            t("暂无匹配食品，可手动添加。", "No matches. Add a food manually.")
          }}
        </p>
      </div>
    </article>
    <div class="stack">
      <article class="card">
        <h2><Droplets />{{ label("water") }} · {{ fmt(day.v.water) }} ml</h2>
        <form class="row" @submit.prevent="drink">
          <input
            required
            type="number"
            min="1"
            max="5000"
            v-model="water"
            aria-label="ml"
          /><button class="primary"><Plus />ml</button>
        </form>
      </article>
      <article class="card">
        <h2>{{ t("饮食记录", "Meal log") }}</h2>
        <div v-for="(a, i) in meals" :key="i">
          <div class="spread section">
            <b>{{ t(...a) }}</b
            ><button
              :aria-label="t(...a)"
              class="link"
              @click="
                meal = i;
                open();
              "
            >
              <Plus />
            </button>
          </div>
          <div
            class="entry"
            v-for="m in day.items.filter((x) => x.meal === i)"
            :key="m.id"
          >
            <button class="grow" @click="open(m.food, m)">
              <div>
                {{ m.food.name
                }}<small
                  >{{ m.amount }} {{ m.food.unit }} ·
                  {{
                    fmt(
                      m.food.kcal == null
                        ? null
                        : (m.food.kcal * m.amount) / m.food.base,
                    )
                  }}
                  kcal</small
                >
              </div>
              <PenLine />
            </button>
            <button
              aria-label="Delete"
              @click="state.meals = state.meals.filter((x) => x.id !== m.id)"
            >
              <Trash2 />
            </button>
          </div>
        </div>
      </article>
    </div>
  </section>
  <dialog ref="edit" @cancel="working && $event.preventDefault()">
    <form @submit.prevent="save">
      <div class="spread">
        <h2>{{ t("记录饮食", "Log food") }}</h2>
        <button
          type="button"
          :disabled="working"
          @click="edit.close()"
          aria-label="Close"
        >
          <X />
        </button>
      </div>
      <label v-if="!id" class="upload"
        ><Camera />{{
          working
            ? t("本机识别中…", "Reading locally…")
            : t("拍照或上传营养表 · 本机 OCR", "Photo or file · local OCR")
        }}<input
          type="file"
          accept="image/*"
          :disabled="working"
          @change="scan"
      /></label>
      <details v-if="ocr">
        <summary>{{ t("核对识别文字", "Review text") }}</summary>
        <pre>{{ ocr }}</pre>
      </details>
      <p role="status">{{ error }}</p>
      <label
        >{{ t("名称", "Name")
        }}<input v-model.trim="draft.name" maxlength="100" required
      /></label>
      <div class="grid2">
        <label
          >{{ t("餐次", "Meal")
          }}<select v-model="meal">
            <option v-for="(a, i) in meals" :value="i" :key="i">
              {{ t(...a) }}
            </option>
          </select></label
        >
        <label
          >{{ t("单位", "Unit")
          }}<select v-model="draft.unit">
            <option>g</option>
            <option>ml</option>
            <option value="份">{{ t("份", "serving") }}</option>
          </select></label
        >
        <label
          >{{ t("营养表基数", "Label base")
          }}<input
            type="number"
            v-model="draft.base"
            required
            min=".01"
            step="any"
        /></label>
        <label
          >{{ t("实际食用量", "Consumed")
          }}<input type="number" v-model="amount" required min=".01" step="any"
        /></label>
        <label v-for="(_, k) in nutrients" :key="k"
          >{{ label(k) }} · {{ unit(k)
          }}<input type="number" min="0" step="any" v-model="draft[k]"
        /></label>
      </div>
      <button class="primary wide" :disabled="working">
        {{ t("核对并保存", "Confirm and save") }}
      </button>
    </form>
  </dialog>
</template>
