// Shared by the UI and Worker. Only coarse, enumerated trends leave the device.
export function trend({ k, now, base, delta, adequate }) {
  return {
    k,
    period: now.n,
    baseline: base.n,
    direction: !now.count
      ? "missing"
      : delta == null
        ? "noBaseline"
        : delta > 0
          ? "higher"
          : delta < 0
            ? "lower"
            : "flat",
    coverage: adequate ? "enough" : "limited",
  };
}

export function publicQuestion(value) {
  if (typeof value !== "string" || value.length > 140) return "";
  const s = value.normalize("NFKC").trim();
  const check = s
    .replace(/(?<!\d)(?:90|30|14|7|3)\s*(?:天|日|days?\b)/gi, "period")
    .replace(/vo2\s*max/gi, "VOmax");
  if (
    /[^\p{Script=Han}a-z ,.!?，。！？、'’“”()\-]|[a-z-]{20,}|(?:[a-f]{4}[- ]){3}|我叫|姓名|住址|我住|名字|手机号码|身份证|密钥|密码|登录码|配对码|微信|邮箱|电话|地址|my name|i live|password|bearer|token|api.?key|[零〇一二两三四五六七八九十百千万点]+\s*(?:步|公斤|千克|斤|小时|分钟|毫升|岁|毫克|次每分)/iu.test(
      check,
    )
  )
    return "";
  return s;
}
