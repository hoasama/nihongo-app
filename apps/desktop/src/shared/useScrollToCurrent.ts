import { watch, type Ref } from "vue";

/**
 * Mở (hoặc quay lại) trang: cuộn danh sách tới mục đang chọn (aria-current="true"), một lần,
 * khi danh sách và dữ liệu `ready` đều có.
 */
export function useScrollToCurrent(list: Ref<HTMLElement | null>, ready: Ref<unknown> = list) {
  const stop = watch(
    [list, ready],
    ([el, ok]) => {
      if (!el || !ok) return;
      (el as HTMLElement).querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
      stop();
    },
    { flush: "post" },
  );
}
