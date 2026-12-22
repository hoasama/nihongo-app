import { watch, type Ref } from "vue";

/**
 * Nhớ các ref trong mục lịch sử của trang, để đi trang khác rồi quay lại vẫn như cũ
 * (mở trang từ menu thì bắt đầu mới).
 */
export function useHistoryState(key: string, refs: Record<string, Ref>) {
  const saved = window.history.state?.[key] as Record<string, unknown> | undefined;
  if (saved) for (const k in refs) refs[k].value = saved[k];
  watch(Object.values(refs), () => {
    const now = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.value]));
    window.history.replaceState({ ...window.history.state, [key]: now }, "");
  });
}
