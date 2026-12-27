// @vitest-environment node
import { expect, it, vi } from "vitest";
import { makeTestDb } from "../../db/__tests__/makeTestDb";
import { ensurePresetDecks, listDecks } from "../../db/srs.repo";
import { mixCards, useStudyQueue } from "../useStudyQueue";

it("mixCards: giữ đủ thẻ, hai chiều của một từ không liền nhau", () => {
  for (const [pairs, singles] of [[1, 1], [2, 0], [3, 0], [10, 0], [4, 5], [0, 3]]) {
    const cards = Array.from({ length: pairs * 2 + singles }, (_, i) => ({
      deck_id: 1, item_type: "word" as const, item_id: i < pairs * 2 ? i >> 1 : i, n: i,
    }));
    for (let run = 0; run < 200; run++) {
      const out = mixCards(cards);
      expect(out.map((c) => c.n).sort((a, b) => a - b)).toEqual(cards.map((c) => c.n));
      expect(out.some((c, i) => c.item_id === out[i + 1]?.item_id)).toBe(false);
    }
  }
});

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
  // Ôn gộp: cùng một từ đến hạn ở hai bộ thì đủ cả hai thẻ.
  const saved = (await listDecks(q, "vocab")).at(-1)!.id;
  raw.exec(`INSERT INTO bookmarks (item_type, item_id) VALUES ('word', 1);
    INSERT INTO cards (deck_id, item_type, item_id, direction, due) VALUES (${saved}, 'word', 1, 'recognition', '2000-01-01')`);
  const all = useStudyQueue(q, null, 0);
  await vi.waitFor(() => expect(all.loading.value).toBe(false));
  expect(all.remaining.value).toBe(2);
  const s = await session(10, true);
  expect([s.remaining.value, s.current.value?.card.item_id]).toEqual([2, 2]);
  await s.grade("good");
  await s.grade("good");
  expect([s.done.value, s.left.value]).toEqual([true, 0]); // thẻ đến hạn không thuộc lượt này
});
