const providers = {
  cloudflare: { model: "@cf/openai/gpt-oss-20b" },
  groq: {
    model: "openai/gpt-oss-20b",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    secret: "GROQ_KEY",
  },
  siliconflow: {
    model: "tencent/Hunyuan-MT-7B",
    endpoint: "https://api.siliconflow.cn/v1/chat/completions",
    secret: "SILICONFLOW_KEY",
  },
};
export async function explain(
  env,
  { provider, direction, coverage, consent },
  call = fetch,
  timeout = 8000,
) {
  const local = (reason) => ({ mode: "local", reason });
  if (
    !Object.hasOwn(providers, provider) ||
    env.FREE_PROVIDER !== provider ||
    consent !== true ||
    env.FREE_ONLY !== "verified"
  )
    return local("disabled");
  if (
    !["higher", "lower", "flat"].includes(direction) ||
    !["limited", "enough"].includes(coverage)
  )
    return local("input");
  const p = providers[provider];
  if (p.secret ? !env[p.secret] : !env.AI) return local("disabled");
  const messages = [
    {
      role: "user",
      content:
        "Choose one explanation tag for a comparison of anonymous means. Return only COVERAGE if limited, otherwise CHANGE for higher or lower, STEADY for flat. " +
        direction +
        " " +
        coverage,
    },
  ];
  let timer;
  const controller = new AbortController();
  try {
    const options = { messages, max_tokens: 256 };
    async function run() {
      if (!p.secret) {
        const r = await env.AI.run(p.model, options);
        return r.response ?? r.choices?.[0]?.message?.content;
      }
      const r = await call(p.endpoint, {
        method: "POST",
        signal: controller.signal,
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + env[p.secret],
        },
        body: JSON.stringify({ ...options, model: p.model }),
      });
      if (!r.ok) throw Error(String(r.status));
      return (await r.json()).choices?.[0]?.message?.content;
    }
    const tag = (
      await Promise.race([
        run(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(Error("timeout"));
          }, timeout);
        }),
      ])
    )?.trim();
    // Never render untrusted model prose or figures.
    if (
      tag !==
      (coverage === "limited"
        ? "COVERAGE"
        : direction === "flat"
          ? "STEADY"
          : "CHANGE")
    )
      return local("invalid");
    return { mode: provider, tag };
  } catch (e) {
    return local(String(e.message).includes("429") ? "quota" : "unavailable");
  } finally {
    clearTimeout(timer);
  }
}
