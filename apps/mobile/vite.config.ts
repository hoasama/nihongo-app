import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";

// base './' để chạy được dưới đường dẫn con (vd GitHub Pages /ten-repo/)
export default defineConfig({
  base: "./",
  plugins: [
    vue(),
    VitePWA({
      // Bản mới tải sẵn rồi chờ, lần mở app sau mới dùng (main.ts). "autoUpdate" thay ngay khi app đang mở và xoá file của bản
      // cũ, nên trang đang chạy không tải được các phần chỉ tải khi cần (vd SDK Claude).
      registerType: "prompt",
      manifest: {
        name: "Nihongo — Học tiếng Nhật",
        short_name: "Nihongo",
        lang: "vi",
        display: "standalone",
        background_color: "#f8f5f2",
        theme_color: "#f8f5f2",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      // seed.bin không nằm trong cache này: worker tải một lần rồi lưu vào OPFS.
      workbox: { clientsClaim: true, globPatterns: ["**/*.{js,css,html,wasm,png,svg,woff2}"] },
    }),
  ],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@sqlite.org/sqlite-wasm"] },
  server: { port: 5199, strictPort: true },
  // allowedHosts: để mở bản build trên iPhone qua Cloudflare Tunnel (link tạm)
  preview: { port: 5199, strictPort: true, allowedHosts: [".trycloudflare.com"] },
});
