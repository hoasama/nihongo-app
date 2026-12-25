// Bài đọc AI tốn lượt gọi API: không được mất khi rời trang hay xoá nhầm.
import { beforeEach, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import type { Reading } from "@nihongo/core/reading/readings";

const api = vi.hoisted(() => ({ reply: (_r: unknown) => {} }));
vi.mock("@nihongo/core/reading/generate", async (original) => ({
  ...(await original<typeof import("@nihongo/core/reading/generate")>()),
  generateReading: () => new Promise((resolve) => (api.reply = resolve)),
}));

const reading = (id: string, titleVi: string): Reading => ({
  id, level: "N5", titleJp: "本", titleVi, sentences: [{ jp: "あ", vi: "a" }],
});
const saved = () => JSON.parse(localStorage.getItem("reading.generated")!).map((r: Reading) => r.titleVi);

const box = { template: "<div><slot/></div>" };
const empty = { template: "<i/>" };
const components = {
  AButton: { template: "<button><slot/></button>" },
  AModal: box,
  ACheckbox: box,
  AInput: empty,
  AInputPassword: empty,
  ATextarea: empty,
  ASelect: empty,
  ASegmented: empty,
  // Như thật: bấm nút thì hộp mở và giữ nguyên tới khi xác nhận hoặc bị dựng lại.
  APopconfirm: {
    emits: ["confirm"],
    data: () => ({ open: false }),
    template: `<div><span @click="open = true"><slot/></span><button v-if="open" class="ok" @click="$emit('confirm')">Xoá</button></div>`,
  },
};

beforeEach(() => {
  vi.resetModules(); // danh sách bài nằm ở cấp module
  localStorage.setItem("reading.generated", JSON.stringify([reading("gen-1", "bài cũ")]));
  setActivePinia(createPinia());
});

async function open() {
  const { default: ReadingPage } = await import("../ReadingPage.vue");
  const w = mount(ReadingPage, { global: { components } });
  const click = (text: string) => w.findAll("button").filter((b) => b.text().includes(text)).at(-1)!.trigger("click");
  return { w, click };
}

it("rời trang khi đang tạo: quay lại vẫn có bài mới, xoá bài cũ không làm mất nó", async () => {
  const first = await open();
  await first.click("Tạo bài");
  first.w.unmount();

  const { w, click } = await open();
  api.reply(reading("gen-2", "bài mới"));
  await flushPromises();
  expect(w.text()).toContain("bài mới");

  await click("bài cũ");
  await click("Xoá bài này");
  await w.get(".ok").trigger("click");
  expect(saved()).toEqual(["bài mới"]);
});

it("bài mới tạo xong khi đang hỏi xoá bài cũ: hộp hỏi đóng lại, không xoá nhầm", async () => {
  const { w, click } = await open();
  await click("Tạo bài");
  await click("bài cũ");
  await click("Xoá bài này");
  expect(w.find(".ok").exists()).toBe(true);

  api.reply(reading("gen-2", "bài mới"));
  await flushPromises();
  expect(w.find(".ok").exists()).toBe(false);
  expect(saved()).toEqual(["bài mới", "bài cũ"]);
});
