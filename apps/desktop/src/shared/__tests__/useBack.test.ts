import { expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createRouter, createWebHashHistory, RouterView } from "vue-router";
import { defineComponent, h } from "vue";
import { useBack } from "../useBack";

const Detail = defineComponent({
  setup() {
    const { label, goBack } = useBack({ path: "/kanji", label: "Danh sách kanji" });
    return () => h("button", { onClick: goBack }, label);
  },
});

it("về đúng trang vừa đi, kể cả sau khi chuyển kanji trước/sau; mở thẳng thì về danh sách", async () => {
  const page = { render: () => h("p", "trang") };
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: "/", component: page },
      { path: "/kanji", component: page },
      { path: "/kanji/:id", component: Detail },
    ],
  });
  await router.push("/kanji/1");
  window.history.replaceState({ ...window.history.state, back: null }, "");
  const w = mount(() => h(RouterView, { key: router.currentRoute.value.fullPath }), { global: { plugins: [router] } });
  await flushPromises();
  expect(w.text()).toBe("Danh sách kanji");
  await w.find("button").trigger("click");
  await flushPromises();
  expect(router.currentRoute.value.path).toBe("/kanji");

  await router.push("/");
  await router.push("/kanji/1");
  await router.replace("/kanji/2");
  await flushPromises();
  expect(w.text()).toBe("Tra từ");
  await w.find("button").trigger("click");
  await expect.poll(() => router.currentRoute.value.path).toBe("/");
});
