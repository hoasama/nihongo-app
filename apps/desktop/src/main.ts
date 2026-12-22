import { createApp } from "vue";
import { createPinia } from "pinia";
import { QueryCache, VueQueryPlugin } from "@tanstack/vue-query";
import Antdv, { message } from "antdv-next";
import App from "./App.vue";
import { router } from "./app/router";
import { useSettings } from "./shared/settingsStore";
import { getDb } from "./db/client";
import { ensurePresetDecks } from "@nihongo/core/db/srs.repo";
import "./index.css";

const app = createApp(App);
app.use(createPinia());
// DB nằm trên máy: không cần mạng, lỗi truy vấn thử lại cũng vô ích.
app.use(VueQueryPlugin, {
  queryClientConfig: {
    queryCache: new QueryCache({
      onError: (e) => {
        console.error(e);
        message.error({ key: "app-error", content: "Không đọc được dữ liệu. Hãy đóng app rồi mở lại." });
      },
    }),
    defaultOptions: {
      queries: { networkMode: "always", retry: false, refetchOnWindowFocus: false },
    },
  },
});
app.use(Antdv);
app.use(router);

// Mọi lỗi không ai bắt (vd ghi DB hỏng) đều báo cho người dùng, thay vì im lặng.
function reportError(e: unknown) {
  console.error(e);
  message.error({ key: "app-error", content: "Có lỗi xảy ra, thay đổi vừa rồi có thể chưa được lưu." });
}
app.config.errorHandler = reportError;
window.addEventListener("unhandledrejection", (e) => reportError(e.reason));

app.mount("#root");

// Nạp cài đặt rồi tạo preset deck (idempotent).
void (async () => {
  await useSettings().load();
  if (typeof window !== "undefined" && window.db) {
    await ensurePresetDecks(getDb());
  }
})();
