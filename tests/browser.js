import { chromium, webkit } from "playwright";
import { preview } from "vite";
import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
import { service } from "./service.js";
import { localDay, shift } from "../src/metrics.js";
const safari = process.env.ENGINE === "webkit";
const dir = safari ? "test-results/webkit" : "test-results";
fs.mkdirSync(dir, { recursive: true });
const server = await preview({ preview: { port: 4187, strictPort: true } });
const svc = await service("http://127.0.0.1:4187");
let browser;
try {
  browser = safari
    ? await webkit.launch()
    : await chromium.launch({
        channel: process.env.BROWSER_CHANNEL || "msedge",
        headless: true,
      });
  const ctx = await browser.newContext({
    isMobile: safari,
    hasTouch: safari,
    viewport: { width: 1440, height: 1024 },
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log("browser", m.text().slice(0, 180));
  });
  const click = (s) => page.locator(s).first().click();
  const nav = (s) => click('nav a[href="#' + s + '"]');
  const shot = async (n) => {
    await page.waitForTimeout(250);
    await page.screenshot({
      path: dir + "/" + n + ".png",
      fullPage: n.startsWith("desktop"),
    });
  };
  const fits = async () =>
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + page.url(),
    );
  const d = localDay();
  await page.goto("http://127.0.0.1:4187/TodayHealth-AI/");
  await page.waitForSelector(".hero");
  await shot("desktop-empty");
  await page.evaluate(() => navigator.serviceWorker.ready);
  console.log("PASS shell and PWA");
  await click("[data-test=record]");
  const modal = page.locator("dialog[open]");
  await modal.locator("input[type=number]").fill("7201");
  await modal.locator(".primary").click();
  await modal.waitFor({ state: "hidden" });
  await page.waitForSelector('.hero:has-text("7,201")');
  await page.reload();
  await page.waitForSelector('.hero:has-text("7,201")');
  await nav("nutrition");
  await page.getByLabel("Search", { exact: true }).fill("白米饭");
  await click(".entry .grow");
  await modal.locator("input[type=number]").nth(1).fill("150");
  await modal.locator(".primary").click();
  await page.waitForSelector('.number:has-text("195")');
  await click(".stack .entry .grow");
  await modal.locator("input[type=number]").nth(1).fill("100");
  await modal.locator(".primary").click();
  await page.waitForSelector('.number:has-text("130")');
  await click("form.row .primary");
  await click(".entry button[aria-label=Star]");
  await click(".card .link");
  const fixture = await sharp(
    Buffer.from(
      '<svg width="800" height="350" xmlns="http://www.w3.org/2000/svg"><rect width="800" height="350" fill="white"/><g font-family="Arial" font-size="48"><text x="40" y="90">Per 100 g</text><text x="40" y="180">Energy 210 kcal</text><text x="40" y="260">Protein 10 g</text></g></svg>',
    ),
  )
    .png()
    .toBuffer();
  await modal.locator("input[type=file]").setInputFiles({
    name: "label.png",
    mimeType: "image/png",
    buffer: fixture,
  });
  await modal.locator("details").waitFor({ timeout: 40000 });
  assert.match(await modal.locator("pre").textContent(), /210/);
  await click("dialog[open] button[aria-label=Close]");
  console.log("PASS IndexedDB / search / portion / water / actual local OCR");
  await nav("settings");
  await page.getByLabel("Language").selectOption("1");
  await page.getByLabel("Theme").selectOption("dark");
  await page.locator(".settings form input[type=number]").first().fill("10000");
  await page.getByText("Save goals").click();

  await click("[data-test=connect]");
  await page.getByLabel("Worker", { exact: true }).fill(svc.url);
  const wizard = page.locator(".wizard[open]");
  assert(await wizard.locator("form button").isDisabled());
  await page.getByLabel("Login key").fill(svc.keys[0]);
  await wizard.locator(".more-metrics summary").click();
  for (const box of await wizard.locator(".choices input").all())
    if (!(await box.isChecked())) await box.check();
  await page.getByLabel("Consent", { exact: true }).check();
  await wizard.locator("form button").click();
  const code = await wizard.locator("[data-test=pair-code]").textContent();
  const result = await svc.post("exchange", null, { code });
  assert.equal(result.status, 200);
  const { key: device } = await result.json();
  assert(device);
  await wizard.getByRole("button", { name: "Close", exact: true }).click();
  page.on("dialog", (d) => d.accept());
  const samples = [];
  for (let i = 0; i < 35; i++) {
    const day = shift(d, -i);
    for (const [metric, unit, value] of [
      ["steps", "steps", 4000 + ((i * 173) % 6100)],
      ["sleep", "h", 7 + 0.5 * Math.sin(i)],
      ["pulse", "bpm", 58 + (i % 4)],
      ["hrv", "ms", 62 + (i % 5)],
      ["weight", "kg", 67 + i / 10],
      ["exercise", "min", 36 + i],
      ["rest", "kcal", 1450],
      ["active", "kcal", 480],
    ]) {
      samples.push({
        metric,
        unit,
        value: Math.round(value * 100) / 100,
        source: "watch",
        at: day + "T00:00:00+14:00",
        date: day,
      });
    }
  }
  while (samples.length)
    assert.equal(
      (await svc.post("ingest", device, { samples: samples.splice(0, 50) }))
        .status,
      200,
    );
  await page.locator(".apple > details > summary").last().click();
  await page.getByText("Reload all", { exact: true }).click();
  await page.waitForSelector(".apple .receipt");
  await page.getByLabel("Language").selectOption("0");
  await page.getByLabel("Theme").selectOption("light");
  await nav("today");
  await page.waitForSelector('.energy:has-text("1,930")');
  await fits();
  await page.addStyleTag({
    content:
      'body::before{content:"模拟测试数据 · SYNTHETIC";position:fixed;right:10px;top:2px;background:#26374a;color:white;padding:1px 8px;font-size:11px;z-index:30;border-radius:4px}',
  });
  await page.waitForTimeout(4500);
  await shot("desktop-synthetic");
  console.log(
    "PASS session / D1 / shortcut upload / cursor pagination / synthetic dashboard",
  );
  await nav("trends");
  await page.getByText("90 天", { exact: true }).click();
  await page.getByText("自定义", { exact: true }).click();
  await page.getByLabel("Start", { exact: true }).fill(shift(d, -5));
  const dl = page.waitForEvent("download");
  await click("button.link");
  assert.equal((await dl).suggestedFilename(), "TodayHealth-" + d + ".json");
  await nav("agent");
  await page.locator(".chip").nth(1).click();
  await page.waitForSelector('.answer:has-text("30/30")');
  await page.getByLabel("Event", { exact: true }).fill("模拟测试");
  await page.getByLabel("Event date").fill(shift(d, -5));
  await click(".topgrid form button");
  await page.waitForSelector('.entry:has-text("3/3")');
  console.log("PASS date filter / export / question / experiment");
  for (const width of [390, 320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    for (const id of ["today", "nutrition", "trends", "agent", "settings"]) {
      await nav(id);
      await page.waitForTimeout(100);
      await fits();
      if (width === 390) await shot("mobile-" + id + "-synthetic");
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Theme").selectOption("dark");
  await nav("today");
  await shot("mobile-dark-synthetic");
  await nav("settings");
  await page.getByText("撤销配对", { exact: true }).click();
  await page.waitForSelector('.apple:has-text("未配对")');
  await page.locator(".apple > details > summary").last().click();
  assert.equal((await svc.post("ingest", device, { samples: [] })).status, 401);
  await page.getByText("退出并清除同步副本", { exact: true }).click();
  await page.waitForSelector('.apple:has-text("尚未连接")');
  await nav("today");
  await page.getByText("—", { exact: true }).first().waitFor();
  console.log(
    "controlled",
    await page.evaluate(() => !!navigator.serviceWorker.controller),
  );
  // Emulate a browser evicting assets after switching origins.
  await page.evaluate(async () => {
    for (const k of await caches.keys())
      if (k.startsWith("todayhealth-ai-")) await caches.delete(k);
  });
  await page.reload();
  await page.waitForSelector(".hero");
  await page.waitForFunction(async () => {
    const names = await caches.keys();
    const k = names.find((id) => id.startsWith("todayhealth-ai-"));
    return k && (await (await caches.open(k)).keys()).length >= 16;
  });
  console.log("PASS static cache eviction and self-repair");
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.hero:has-text("7,201")');
  await nav("nutrition");
  await page.waitForSelector('.number:has-text("130")');
  await nav("agent");
  await page.locator(".chip").first().click();
  await page.waitForSelector('.insight:has-text("本地分析")');
  await nav("settings");
  await page.getByText("清除本机数据", { exact: true }).click();
  await page.waitForTimeout(800);
  await nav("today");
  await page.waitForSelector('.hero:has-text("设置步数目标")');
  assert(!(await page.locator(".hero").textContent()).includes("7,201"));
  const cache = await page.evaluate(async () =>
    Promise.all(
      (await caches.keys()).map(async (k) =>
        (await (await caches.open(k)).keys()).map((r) => r.url),
      ),
    ),
  );
  assert(cache.flat().every((s) => s.includes("/TodayHealth-AI/")));
  assert.deepEqual(errors, []);
  console.log(
    "PASS widths 320/390/768/1024/1440 / sign-out / offline reload / static-only cache",
  );
} finally {
  await browser?.close();
  await svc.stop();
  await server.close();
}
