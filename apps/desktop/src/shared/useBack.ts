import { useRouter } from "vue-router";

const LABELS: [string, string][] = [
  ["/word", "Chi tiết từ"],
  ["/kanji/", "Kanji"],
  ["/kanji", "Danh sách kanji"],
  ["/grammar", "Ngữ pháp"],
  ["/saved", "Đã lưu"],
  ["/read", "Luyện đọc"],
  ["/conjugation", "Chia thể"],
];

/** Nút quay lại của trang chi tiết: về đúng trang vừa đi; mở thẳng thì về trang fallback. */
export function useBack(fallback: { path: string; label: string }) {
  const router = useRouter();
  const back = window.history.state?.back as string | null | undefined;
  const label = !back
    ? fallback.label
    : back === "/"
      ? "Tra từ"
      : (LABELS.find(([p]) => back.startsWith(p))?.[1] ?? "Quay lại");
  return { label, goBack: () => (back ? router.back() : router.push(fallback.path)) };
}
