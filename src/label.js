// Conservative line parser. Reject ambiguous paired columns and inequality signs.
export default function parseLabel(text) {
  const s = text
    .replace(/\r/g, "\n")
    .replace(/([一-龥])[ \t]+(?=[一-龥])/g, "$1")
    .replace(
      /([A-Za-z一-龥])\s*[:：]?\n+\s*(?=\d+(?:[.,]\d+)?\s*(?:mg|g|克|kcal|kj|千焦|毫克))/gi,
      "$1 ",
    )
    .replace(/(\d)\s*千焦耳/g, "$1千焦")
    .replace(/：/g, ":")
    .replace(/(\d)，(?=\d)/g, "$1.")
    .replace(/(\d),(?=\d{1,2}\b)/g, "$1.");
  const out = { source: "包装标示" },
    lines = s
      .split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean);
  const per = s.match(/(?:每|per\s*)\s*(\d+(?:\.\d+)?)\s*(ml|毫升|g|克)/i);
  if (per) {
    out.base = +per[1];
    out.unit = /ml|毫升/i.test(per[2]) ? "ml" : "g";
  } else if (/每份|per serving|per portion/i.test(s)) {
    out.unit = "份";
    out.base = 1;
  }
  let portion = s.match(
    /(?:每份|份量|serving size|per serving|per portion)[^\d\n]{0,10}(\d+(?:\.\d+)?\s*(?:ml|毫升|g|克))/i,
  );
  if (portion) out.portion = portion[1];
  let net = s.match(
    /(?:净含量|net (?:weight|wt|contents?))\s*[:.]?\s*(\d+(?:\.\d+)?\s*(?:kg|ml|g|克|千克|毫升|l|升))/i,
  );
  if (net) out.net = net[1];
  let title = s.match(/(?:食品名称|品名|product name)\s*:?\s*([^\n]+)/i);
  if (title) out.name = title[1].trim();
  else if (
    lines[0] &&
    !/nutrition|营养|每|per |energy|\d|protein|fat|盐|糖|碳水|蛋白|脂肪|能量/i.test(
      lines[0],
    )
  )
    out.name = lines[0];
  const patterns = {
    protein: /蛋白质|protein/i,
    carb: /碳水化合物|carbohydrates?/i,
    fibre: /膳食纤维|fib(?:re|er)/i,
    fat: /^(?:总脂肪|脂肪|(?:total )?fat\b)/i,
    sugar: /^(?:其中|of which)?[\s:—-]*(?:总糖|糖|(?:total )?sugars?)/i,
    sodium: /钠|sodium/i,
    salt: /^(?:食盐|盐|salt)/i,
  };
  const found = {};
  for (let line of lines) {
    if (/[<≤]/.test(line)) continue;
    for (let key of ["kcal", "kj", ...Object.keys(patterns)]) {
      let re =
        key === "kcal"
          ? /(\d+(?:\.\d+)?)\s*(?:kcal|千卡|大卡)/gi
          : key === "kj"
            ? /(\d+(?:\.\d+)?)\s*(?:kj|千焦)/gi
            : /(\d+(?:\.\d+)?)\s*(mg|毫克|g|克)/gi;
      if (patterns[key] && !patterns[key].test(line)) continue;
      let m;
      while ((m = re.exec(line))) {
        let v = +m[1],
          mg = /mg|毫克/i.test(m[2] || "");
        if (key === "kj") v /= 4.184;
        else if (key === "sodium") v *= mg ? 1 : 1000;
        else if (key === "salt") v *= mg ? 0.4 : 400;
        else if (mg) v /= 1000;
        (found[key] || (found[key] = [])).push(v);
      }
    }
  }
  for (let k of [
    "kcal",
    "protein",
    "carb",
    "fat",
    "sugar",
    "fibre",
    "sodium",
  ]) {
    let a =
      found[k] ||
      (k === "kcal" ? found.kj : k === "sodium" ? found.salt : null);
    if (a && a.length === 1) out[k] = +a[0].toFixed(3);
  }
  return out;
}
