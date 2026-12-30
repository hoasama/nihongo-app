import { createApp } from "vue";
import { IonicVue, toastController } from "@ionic/vue";
import { createRouter, createWebHashHistory } from "@ionic/vue-router";
import { VueQueryPlugin } from "@tanstack/vue-query";
import App from "./App.vue";
import TabsPage from "./pages/TabsPage.vue";
import DictionaryPage from "./pages/DictionaryPage.vue";
import WordPage from "./pages/WordPage.vue";
import AboutPage from "./pages/AboutPage.vue";
import KanjiListPage from "./pages/KanjiListPage.vue";
import KanjiPage from "./pages/KanjiPage.vue";
import LearnPage from "./pages/LearnPage.vue";
import GrammarListPage from "./pages/GrammarListPage.vue";
import GrammarPage from "./pages/GrammarPage.vue";
import GrammarQuizPage from "./pages/GrammarQuizPage.vue";
import ConjListPage from "./pages/ConjListPage.vue";
import ConjPage from "./pages/ConjPage.vue";
import ReadingListPage from "./pages/ReadingListPage.vue";
import ReadingNewPage from "./pages/ReadingNewPage.vue";
import ReadingPage from "./pages/ReadingPage.vue";
import SettingsPage from "./pages/SettingsPage.vue";
import ReviewPage from "./pages/ReviewPage.vue";
import StudyPage from "./pages/StudyPage.vue";
import ProgressPage from "./pages/ProgressPage.vue";
import SavedPage from "./pages/SavedPage.vue";
import "@ionic/vue/css/core.css";
import "@ionic/vue/css/normalize.css";
import "@ionic/vue/css/structure.css";
import "@ionic/vue/css/typography.css";
import "@ionic/vue/css/padding.css";
import "@ionic/vue/css/palettes/dark.class.css";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./index.css";
import { applyTheme } from "./shared/settings";

applyTheme();

/** Trang chi tiết nằm trong từng tab, nên mở từ đâu thì tab đó vẫn sáng và quay lại đúng chỗ. */
const details = (tab: string) => [
  { path: `${tab}/word/:id`, component: WordPage },
  { path: `${tab}/kanji/:id`, component: KanjiPage },
  { path: `${tab}/grammar/:id`, component: GrammarPage },
];

// Bản mới tải sẵn từ lần mở trước (xem registerType trong vite.config.ts): chuyển sang ngay lúc khởi động, khi chưa có gì dở dang.
navigator.serviceWorker?.getRegistration().then((reg) => {
  if (!reg?.waiting) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  reg.waiting.postMessage({ type: "SKIP_WAITING" });
});

// hash history: host tĩnh (GitHub Pages) không cần cấu hình chuyển hướng
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: "/",
      component: TabsPage,
      children: [
        { path: "", redirect: "/review" },
        { path: "dictionary", component: DictionaryPage },
        { path: "dictionary/about", component: AboutPage },
        { path: "kanji", component: KanjiListPage },
        { path: "learn", component: LearnPage },
        { path: "learn/grammar", component: GrammarListPage },
        { path: "learn/conjugation", component: ConjListPage },
        { path: "learn/conjugation/:kind/:form", component: ConjPage },
        { path: "learn/reading", component: ReadingListPage },
        { path: "learn/reading/new", component: ReadingNewPage },
        { path: "learn/reading/:id", component: ReadingPage },
        { path: "review", component: ReviewPage },
        { path: "review/progress", component: ProgressPage },
        { path: "review/settings", component: SettingsPage },
        { path: "review/settings/about", component: AboutPage },
        { path: "saved", component: SavedPage },
        ...["dictionary", "kanji", "learn", "review", "saved"].flatMap(details),
        { path: "review/session/grammar", component: GrammarQuizPage },
        ...["review", "saved"].map((tab) => ({ path: `${tab}/session/:deckId`, component: StudyPage })),
      ],
    },
  ],
});

// Lỗi không ai bắt (vd ghi điểm ôn thẻ hỏng) vẫn phải báo, không im lặng.
async function reportError(e: unknown) {
  console.error(e);
  const toast = await toastController.create({ message: "Có lỗi xảy ra, thay đổi vừa rồi có thể chưa được lưu.", duration: 5000, position: "top" });
  await toast.present();
}
addEventListener("unhandledrejection", (e) => void reportError(e.reason));

const app = createApp(App);
app.config.errorHandler = (e) => void reportError(e);
app
  .use(IonicVue)
  .use(router)
  // DB nằm trên máy: không cần mạng, lỗi truy vấn thử lại cũng vô ích.
  .use(VueQueryPlugin, {
    queryClientConfig: {
      defaultOptions: {
        queries: { networkMode: "always", retry: false, refetchOnWindowFocus: false },
        mutations: { networkMode: "always" },
      },
    },
  })
  .mount("#app");
