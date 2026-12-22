import { expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref } from "vue";
import { useScrollToCurrent } from "../useScrollToCurrent";

it("cuộn tới mục đang chọn đúng một lần, sau khi có dữ liệu", async () => {
  const scrolled = vi.fn();
  Element.prototype.scrollIntoView = function () {
    scrolled(this.textContent);
  };
  const items = ref<string[]>();
  mount(
    defineComponent(() => {
      const list = ref<HTMLElement | null>(null);
      useScrollToCurrent(list, items);
      return () => h("ul", { ref: list }, items.value?.map((t) => h("li", { "aria-current": t === "b" }, t)));
    }),
  );
  await nextTick();
  expect(scrolled).not.toHaveBeenCalled();
  items.value = ["a", "b"];
  await nextTick();
  items.value = ["a", "b", "c"];
  await nextTick();
  expect(scrolled.mock.calls).toEqual([["b"]]);
});
