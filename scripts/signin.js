import fs from "node:fs";
import { createHash } from "node:crypto";
import readline from "node:readline/promises";
if (!process.stdout.isTTY || !process.stdin.isTTY)
  throw Error("Use the interactive desktop launcher.");
const ui = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
try {
  const host = fs.readFileSync("private/endpoint.local", "utf8").trim();
  const pin = fs.readFileSync("private/endpoint.sha256.local", "utf8").trim();
  if (
    !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(host) ||
    createHash("sha256").update(host).digest("hex") !== pin
  )
    throw Error();
  console.log("仅在此网站使用  " + host + "/TodayHealth-AI/");
  const ok = await ui.question("确认申请一次性登录码？按 Y 后回车。 ");
  if (ok.toLowerCase() === "y") {
    const key = fs.readFileSync("private/live.key", "utf8").trim();
    const r = await fetch(host + "/login-code", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({ consent: true }),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw Error();
    const { code } = await r.json();
    if (!/^([0-9A-F]{4}-){4}[0-9A-F]{4}$/.test(code)) throw Error();
    process.stdout.write("\x1b[?1049h\x1b[2J\x1b[H");
    console.log(
      "一次性登录码，仅本人使用，5 分钟有效。请勿截图或分享。\n\n   " +
        code +
        "\n",
    );
    const timer = setTimeout(() => ui.close(), 300000);
    await ui.question("完成后按回车关闭。");
    clearTimeout(timer);
  }
} catch {
  await ui.question("无法获取，请检查专用站点配置和网络。按回车关闭。");
} finally {
  process.stdout.write("\x1b[2J\x1b[H\x1b[?1049l");
  ui.close();
}
