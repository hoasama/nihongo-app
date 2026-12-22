// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { makeTestDb, type TestDb } from "./makeTestDb";
import {
  addBookmark,
  removeBookmark,
  restoreBookmark,
  isBookmarked,
  listBookmarksDetailed,
  getNote,
  saveNote,
  getSetting,
  setSetting,
} from "../user.repo";

describe("user.repo", () => {
  let t: TestDb;
  beforeEach(() => {
    t = makeTestDb();
  });

  it("bookmark: thêm / kiểm tra / liệt kê / xoá", async () => {
    expect(await isBookmarked(t.q, "word", 1)).toBe(false);
    await addBookmark(t.q, "word", 1);
    await addBookmark(t.q, "word", 1); // idempotent
    expect(await isBookmarked(t.q, "word", 1)).toBe(true);
    expect(await listBookmarksDetailed(t.q)).toHaveLength(1);
    await removeBookmark(t.q, "word", 1);
    expect(await isBookmarked(t.q, "word", 1)).toBe(false);
  });

  it("restoreBookmark: giữ id và thứ tự", async () => {
    t.raw.exec(`INSERT INTO bookmarks (id, item_type, item_id, created_at) VALUES
      (1,'word',1,'2026-01-01 00:00:00'),(2,'word',2,'2026-01-02 00:00:00'),(3,'word',3,'2026-01-03 00:00:00')`);
    const before = await listBookmarksDetailed(t.q);
    const mid = before.find((b) => b.id === 2)!;
    await removeBookmark(t.q, "word", 2);
    await restoreBookmark(t.q, mid);
    await restoreBookmark(t.q, mid); // idempotent
    expect(await listBookmarksDetailed(t.q)).toEqual(before);
  });

  it("note: lưu / đọc / xoá khi rỗng", async () => {
    expect(await getNote(t.q, "kanji", 5)).toBeNull();
    await saveNote(t.q, "kanji", 5, "ghi chú");
    expect(await getNote(t.q, "kanji", 5)).toBe("ghi chú");
    await saveNote(t.q, "kanji", 5, "sửa lại");
    expect(await getNote(t.q, "kanji", 5)).toBe("sửa lại");
    await saveNote(t.q, "kanji", 5, "   ");
    expect(await getNote(t.q, "kanji", 5)).toBeNull();
  });

  it("listBookmarksDetailed trả nhãn từ seed", async () => {
    t.raw.exec(
      `INSERT INTO words (id, headword, reading_kana, reading_romaji, is_common) VALUES (1,'水','みず','mizu',1)`,
    );
    await addBookmark(t.q, "word", 1);
    const list = await listBookmarksDetailed(t.q);
    expect(list[0].label).toBe("水");
    expect(list[0].item_type).toBe("word");
  });

  it("listBookmarksDetailed: cách đọc, Hán-Việt ghép từ kanji, nghĩa", async () => {
    t.raw.exec(
      `INSERT INTO words (id, headword, reading_kana, reading_romaji, is_common) VALUES (2,'夏休','なつやすみ','natsuyasumi',1);
       INSERT INTO kanji (id, literal, han_viet, meaning_vi) VALUES (10,'休','Hưu',NULL), (11,'夏','Hạ, Giá','mùa hè');
       INSERT INTO kanji_words (kanji_id, word_id) VALUES (10,2), (11,2);
       INSERT INTO senses (word_id, order_idx, gloss_vi) VALUES (2,0,'kỳ nghỉ hè');`,
    );
    await addBookmark(t.q, "word", 2);
    await addBookmark(t.q, "kanji", 11);
    const list = await listBookmarksDetailed(t.q);
    const w = list.find((b) => b.item_type === "word")!;
    expect(w).toMatchObject({ reading: "なつやすみ", romaji: "natsuyasumi", han_viet: "Hạ Hưu", meaning: "kỳ nghỉ hè" });
    const k = list.find((b) => b.item_type === "kanji")!;
    expect(k).toMatchObject({ label: "夏", han_viet: "Hạ", meaning: "mùa hè" });
  });

  it("setting: get null → set → get", async () => {
    expect(await getSetting(t.q, "theme")).toBeNull();
    await setSetting(t.q, "theme", "dark");
    expect(await getSetting(t.q, "theme")).toBe("dark");
    await setSetting(t.q, "theme", "light");
    expect(await getSetting(t.q, "theme")).toBe("light");
  });
});
