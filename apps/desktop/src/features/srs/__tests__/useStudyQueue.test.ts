import { beforeEach, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const { recordReview } = vi.hoisted(() => ({ recordReview: vi.fn() }));
vi.mock("../../../db/client", () => ({ getDb: () => ({}) }));
vi.mock("@nihongo/core/db/srs.repo", () => ({
  getDeckCounts: async () => ({ due: 2, newRemaining: 0 }),
  getDueCards: async () => [{ id: 1, lapses: 0 }, { id: 2, lapses: 0 }],
  introduceNewCards: async () => [],
  getCardContent: async () => ({}),
  recordReview,
}));
import { useStudyQueue } from "../useStudyQueue";

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999); // giữ nguyên thứ tự thẻ
  setActivePinia(createPinia());
  recordReview.mockReset().mockImplementation(async (_db, card, r) => ({ ...card, lapses: card.lapses + (r === "again" ? 1 : 0) }));
});

it("trộn ngẫu nhiên thứ tự thẻ, không mất thẻ nào", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const s = useStudyQueue(1);
  await flushPromises();
  expect(s.current.value?.card.id).toBe(2);
  await s.grade("good");
  expect(s.current.value?.card.id).toBe(1);
  expect(s.remaining.value).toBe(1);
});

it("bấm chấm điểm liên tiếp chỉ tính một lần, không nhảy qua thẻ sau", async () => {
  const s = useStudyQueue(1);
  await flushPromises();
  await Promise.all([s.grade("good"), s.grade("good")]);
  expect(recordReview).toHaveBeenCalledOnce();
  expect(s.current.value?.card.id).toBe(2);
});

it("thẻ bấm Lại quay lại cuối phiên với lịch mới", async () => {
  const s = useStudyQueue(1);
  await flushPromises();
  await s.grade("again");
  await s.grade("good");
  expect(s.current.value?.card).toMatchObject({ id: 1, lapses: 1 });
});

it("ghi hỏng thì giữ nguyên thẻ và chấm lại được", async () => {
  const s = useStudyQueue(1);
  await flushPromises();
  recordReview.mockRejectedValueOnce(new Error("ổ đĩa đầy"));
  await expect(s.grade("good")).rejects.toThrow();
  expect(s.current.value?.card.id).toBe(1);
  await s.grade("good");
  expect(s.current.value?.card.id).toBe(2);
});
