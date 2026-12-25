// @vitest-environment node
import { expect, it, vi } from "vitest";
import { makeTestDb } from "../../db/__tests__/makeTestDb";
import { ensurePresetDecks, listDecks } from "../../db/srs.repo";
import { useStudyQueue } from "../useStudyQueue";

it("chỉ học thẻ mới, hoặc chỉ ôn thẻ đến hạn", async () => {
  const { q, raw } = makeTestDb();
  raw.exec("INSERT INTO words (id, headword, reading_kana, jlpt_level) VALUES (1,'食べる','たべる','N5'),(2,'飲む','のむ','N5')");
  await ensurePresetDecks(q);
  const deck = (await listDecks(q, "vocab"))[0].id;
  raw.exec(`INSERT INTO cards (deck_id, item_type, item_id, direction, due) VALUES (${deck}, 'word', 1, 'recognition', '2000-01-01')`);
  const session = async (perDay: number, newOnly?: boolean) => {
    const s = useStudyQueue(q, deck, perDay, newOnly);
    await vi.waitFor(() => expect(s.loading.value).toBe(false));
    return s;
  };
  expect((await session(0)).remaining.value).toBe(1);
  const s = await session(10, true);
  expect([s.remaining.value, s.current.value?.card.item_id]).toEqual([2, 2]);
  await s.grade("good");
  await s.grade("good");
  expect([s.done.value, s.left.value]).toEqual([true, 0]); // thẻ đến hạn không thuộc lượt này
});
