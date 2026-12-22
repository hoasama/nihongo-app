import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";

// base './' để chạy được dưới đường dẫn con (vd GitHub Pages /ten-repo/)
export default defineConfig({
  base: "./",
  plugins: [
    vue(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Nihongo — Học tiếng Nhật",
        short_name: "Nihongo",
        lang: "vi",
        display: "standalone",
        background_color: "#fff1e6",
        theme_color: "#fff1e6",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      // seed.bin không nằm trong cache này: worker tải một lần rồi lưu vào OPFS.
      workbox: { globPatterns: ["**/*.{js,css,html,wasm,png}"] },
    }),
  ],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@sqlite.org/sqlite-wasm"] },
  server: { port: 5199, strictPort: true },
  // allowedHosts: để mở bản build trên iPhone qua Cloudflare Tunnel (link tạm)
  preview: { port: 5199, strictPort: true, allowedHosts: [".trycloudflare.com"] },
});
