// Component dùng chung phải theo đúng itemId khi đổi mục, dù nơi dùng không đặt :key.
import { beforeEach, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import type { Component } from "vue";

const { notes, marks, db } = vi.hoisted(() => ({
  notes: new Map<number, string>(),
  marks: new Set<number>(),
  db: { broken: false },
}));
vi.mock("../../db/client", () => ({ getDb: () => ({}) }));
vi.mock("@nihongo/core/db/user.repo", () => ({
  getNote: async (_db: unknown, _type: string, id: number) => notes.get(id) ?? null,
  saveNote: async (_db: unknown, _type: string, id: number, body: string) => {
    if (db.broken) throw new Error("ổ đĩa đầy");
    notes.set(id, body);
  },
  isBookmarked: async (_db: unknown, _type: string, id: number) => marks.has(id),
  addBookmark: async (_db: unknown, _type: string, id: number) => void marks.add(id),
  removeBookmark: async (_db: unknown, _type: string, id: number) => void marks.delete(id),
}));

import BookmarkButton from "../BookmarkButton.vue";
import NoteEditor from "../NoteEditor.vue";

const errors = vi.fn();
async function setup(component: Component, queryClient = new QueryClient()) {
  const wrapper = mount(component, {
    props: { itemType: "word", itemId: 1 },
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      config: { errorHandler: errors },
      components: {
        ATextarea: {
          props: ["value"],
          emits: ["update:value"],
          template: `<textarea :value="value" @input="$emit('update:value', $event.target.value)" />`,
        },
      },
    },
  });
  await flushPromises();
  const open = async (itemId: number) => {
    await wrapper.setProps({ itemId });
    await flushPromises();
  };
  return { wrapper, open };
}

beforeEach(() => {
  errors.mockClear();
  db.broken = false;
  marks.clear();
  notes.clear();
  notes.set(1, "một");
  notes.set(2, "hai");
});

it("BookmarkButton: trạng thái lưu và nút bấm theo đúng mục đang chọn", async () => {
  marks.add(1);
  const { wrapper, open } = await setup(BookmarkButton);
  expect(wrapper.attributes("aria-pressed")).toBe("true");
  await open(2);
  expect(wrapper.attributes("aria-pressed")).toBe("false");
  await open(1); // đã có trong cache
  expect(wrapper.attributes("aria-pressed")).toBe("true");
  await open(2);
  await wrapper.trigger("click");
  await flushPromises();
  expect(wrapper.attributes("aria-pressed")).toBe("true");
  expect([...marks]).toEqual([1, 2]);
});

it("BookmarkButton: bấm lưu thì danh sách ở Tra từ (bộ lọc ★) được tải lại", async () => {
  const qc = new QueryClient();
  qc.setQueryData(["word-list", "", "fav", "all"], []);
  const { wrapper } = await setup(BookmarkButton, qc);
  await wrapper.trigger("click");
  await flushPromises();
  expect(qc.getQueryState(["word-list", "", "fav", "all"])?.isInvalidated).toBe(true);
});

it("NoteEditor: hiện đúng ghi chú, lưu phần vừa gõ vào đúng mục", async () => {
  const { wrapper, open } = await setup(NoteEditor);
  const box = wrapper.find("textarea");
  expect(box.element.value).toBe("một");

  await box.setValue("một sửa");
  expect(notes.get(1)).toBe("một sửa"); // ghi ngay, đóng app liền cũng không mất
  await open(2);
  expect(box.element.value).toBe("hai");
  await open(1); // đã có trong cache
  expect(box.element.value).toBe("một sửa");
  await box.setValue("một sửa nữa");
  wrapper.unmount();
  await flushPromises();
  expect([...notes]).toEqual([[1, "một sửa nữa"], [2, "hai"]]);
});

it("NoteEditor: lưu xong thì báo Đã lưu, lưu hỏng hoặc sang mục khác thì ẩn", async () => {
  const { wrapper, open } = await setup(NoteEditor);
  const saved = () => wrapper.find('[role="status"] [aria-label="Đã lưu"]').exists();
  const box = wrapper.find("textarea");
  expect(saved()).toBe(false);
  await box.setValue("a");
  await flushPromises();
  expect(saved()).toBe(true);
  db.broken = true;
  await box.setValue("ab");
  await flushPromises();
  expect(saved()).toBe(false);
  db.broken = false;
  await open(2); // mục 1 được lưu lại, nhưng mục 2 không báo
  expect(saved()).toBe(false);
});

it("NoteEditor: lưu hỏng thì báo lỗi, giữ chữ và lưu lại được", async () => {
  const { wrapper, open } = await setup(NoteEditor);
  const box = wrapper.find("textarea");
  db.broken = true;
  await box.setValue("chưa lưu");
  await flushPromises();
  expect(errors).toHaveBeenCalledOnce();
  await open(2);
  expect(box.element.value).toBe("hai");
  await open(1);
  expect(box.element.value).toBe("chưa lưu");
  db.broken = false;
  await open(2);
  expect([...notes]).toEqual([[1, "chưa lưu"], [2, "hai"]]);
});
