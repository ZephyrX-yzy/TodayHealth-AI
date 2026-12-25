const nutrients = {
  kcal: "能量",
  protein: "蛋白质",
  carb: "碳水",
  fat: "脂肪",
  fibre: "纤维",
  sugar: "糖",
  sodium: "钠",
};
function num(x, max = 100000, min = 0) {
  if (x == null || x === "") return null;
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(String(x)) || +x > max || +x < min)
    throw Error("请输入 " + min + " 至 " + max + " 的数字");
  return +x;
}
function food(d) {
  let r = {
    name: (d.name || "").trim(),
    brand: d.brand || "",
    region: d.region || "",
    source: d.source || "个人估算",
    updated: d.updated || new Date().toISOString().slice(0, 10),
    unit: d.unit,
    base: num(d.base, 10000, 0.01),
    net: d.net || "",
    portion: d.portion || "",
  };

  if (!r.name || !r.base || !["g", "ml", "份"].includes(r.unit))
    throw Error("请填名称和营养表对应的份量");
  for (let key of ["brand", "region", "source", "updated", "net", "portion"])
    if (typeof r[key] !== "string" || r[key].length > 250)
      throw Error("食品字段格式错误");
  if (r.name.length > 250) throw Error("名称过长");
  for (const k in nutrients)
    r[k] = num(d[k], k === "sodium" ? 1000000 : 100000);
  if (Object.keys(nutrients).every((k) => r[k] == null))
    throw Error("请至少填写一项营养值");
  return r;
}
function targets(p, w) {
  if (
    !p ||
    !p.safe ||
    p.age < 19 ||
    p.age > 78 ||
    !w ||
    !p.height ||
    !p.sex ||
    !p.age
  )
    return {};
  let bmi = w / Math.pow(p.height / 100, 2);
  if (bmi < 18.5 || bmi > 40) return {};
  let ree = 10 * w + 6.25 * p.height - 5 * p.age + (p.sex === "男" ? 5 : -161);
  if (ree <= 0 || p.height < 120 || p.height > 230) return {};
  let total = Math.round(ree * p.pal),
    dir = p.mode === "减脂" ? -1 : p.mode === "增肌" ? 1 : 0;
  let block =
    (dir < 0 &&
      (bmi < 20 ||
        (p.goal && p.goal / Math.pow(p.height / 100, 2) < 18.5) ||
        (p.goal && w <= p.goal))) ||
    (dir > 0 && p.goal && w >= p.goal);
  let kcal = block ? total : Math.round(total * (1 + (dir * p.delta) / 100));
  return {
    ree: Math.round(ree),
    total,
    block: !!block,
    kcal,
    protein: Math.round((kcal * p.pro) / 400),
    fat: Math.round((kcal * p.fat) / 900),
    carb: Math.round((kcal * (100 - p.pro - p.fat)) / 400),
    fibre: 25,
  };
}
function summary(db, d) {
  let a = db.days[d] || {},
    h = a.h || {},
    list = a.items || [],
    v = {},
    partial = {};
  for (let k in h) v[k] = h[k].value;
  for (let k in nutrients) {
    let have = list.filter((x) => x.food[k] != null);
    if (have.length)
      v[k] = have.reduce((s, x) => s + (x.food[k] * x.amount) / x.food.base, 0);
    partial[k] = have.length < list.length;
  }
  return { v, partial };
}
export { food, targets, nutrients, summary };
