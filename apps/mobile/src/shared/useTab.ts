import { useRoute } from "vue-router";

const LABELS: Record<string, string> = {
  "/dictionary": "Tra từ",
  "/kanji": "Kanji",
  "/learn": "Học",
  "/learn/grammar": "Ngữ pháp",
  "/learn/conjugation": "Chia thể",
  "/learn/reading": "Luyện đọc",
  "/review": "Hôm nay",
  "/review/progress": "Tiến độ",
  "/review/settings": "Cài đặt",
  "/saved": "Đã lưu",
};

/** Tab chứa trang này ("/dictionary"…) và chữ trên nút quay lại (tên màn vừa rời đi). */
export function useTab() {
  const base = `/${useRoute().path.split("/")[1]}`;
  const back: unknown = history.state?.back; // vue-router ghi đường dẫn trước đó vào đây
  return { base, backLabel: typeof back === "string" ? (LABELS[back] ?? "Quay lại") : LABELS[base] };
}
