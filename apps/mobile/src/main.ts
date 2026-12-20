import { createApp } from "vue";
import { IonicVue } from "@ionic/vue";
import { createRouter, createWebHashHistory } from "@ionic/vue-router";
import { VueQueryPlugin } from "@tanstack/vue-query";
import App from "./App.vue";
import DictionaryPage from "./pages/DictionaryPage.vue";
import WordPage from "./pages/WordPage.vue";
import AboutPage from "./pages/AboutPage.vue";
import "@ionic/vue/css/core.css";
import "@ionic/vue/css/normalize.css";
import "@ionic/vue/css/structure.css";
import "@ionic/vue/css/typography.css";
import "@ionic/vue/css/padding.css";
import "@ionic/vue/css/palettes/dark.system.css";
import "./index.css";

// hash history: host tĩnh (GitHub Pages) không cần cấu hình chuyển hướng
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", component: DictionaryPage },
    { path: "/word/:id", component: WordPage },
    { path: "/about", component: AboutPage },
  ],
});

createApp(App)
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
