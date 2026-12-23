import { beforeEach, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

const { recordReview, getDueCards, getDeckCounts } = vi.hoisted(() => ({ recordReview: vi.fn(), getDueCards: vi.fn(), getDeckCounts: vi.fn() }));
vi.mock("../../../db/client", () => ({ getDb: () => ({}) }));
vi.mock("@nihongo/core/db/srs.repo", () => ({
  getDeckCounts,
  getDueCards,
  introduceNewCards: async () => [],
  getCardContent: async () => ({}),
  recordReview,
}));
import { useStudyQueue } from "../useStudyQueue";

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0.999); // giữ nguyên thứ tự thẻ
  setActivePinia(createPinia());
  getDueCards.mockReset().mockResolvedValue([{ id: 1, lapses: 0 }, { id: 2, lapses: 0 }]);
  getDeckCounts.mockReset().mockResolvedValue({ due: 0, newRemaining: 0 });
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

it("đọc bộ thẻ hỏng thì báo lỗi, không treo ở đang tải hay báo đã ôn xong", async () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  getDueCards.mockRejectedValueOnce(new Error("hỏng"));
  const s = useStudyQueue(1);
  await flushPromises();
  expect([s.loading.value, s.failed.value, s.done.value]).toEqual([false, true, false]);
});

it("hết lượt mà còn thẻ đến hạn thì báo số còn lại và ôn tiếp được", async () => {
  const s = useStudyQueue(1);
  await flushPromises();
  await s.grade("good");
  getDeckCounts.mockResolvedValue({ due: 60, newRemaining: 0 });
  await s.grade("good");
  expect([s.done.value, s.left.value]).toEqual([true, 60]);
  getDueCards.mockResolvedValue([{ id: 3, lapses: 0 }]);
  s.start();
  await flushPromises();
  expect([s.done.value, s.left.value, s.current.value?.card.id]).toEqual([false, 0, 3]);
});

it("không đếm lại được thẻ thì báo lỗi, không báo đã ôn hết và không ghi lặp", async () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  const s = useStudyQueue(1);
  await flushPromises();
  await s.grade("good");
  getDeckCounts.mockRejectedValueOnce(new Error("hỏng"));
  await s.grade("good");
  await s.grade("good");
  expect([s.failed.value, s.done.value, recordReview.mock.calls.length]).toEqual([true, false, 2]);
});
