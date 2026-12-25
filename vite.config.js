import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { prepare } from "./scripts/assets.js";
await prepare();
export default defineConfig({
  base: "/TodayHealth-AI/",
  plugins: [vue()],
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
});
