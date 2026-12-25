import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";
createApp(App).mount("#app");
if (import.meta.env.PROD && navigator.serviceWorker)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => window.dispatchEvent(new Event("pwa-error")));

if (import.meta.env.PROD && navigator.serviceWorker) {
  const repair = () => {
    if (!document.hidden && navigator.onLine)
      navigator.serviceWorker.controller?.postMessage("restore-static");
  };
  window.addEventListener("pageshow", repair);
  window.addEventListener("online", repair);
  document.addEventListener("visibilitychange", repair);
  navigator.serviceWorker.ready.then(repair);
}
