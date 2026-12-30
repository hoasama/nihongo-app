// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { makeTestDb, type TestDb } from "./makeTestDb";
import { ensurePresetDecks, listDecks } from "../srs.repo";
import { getNewCards, saveNewCard, getDeckCounts } from "../srs.repo";
import { getDueCards, getCardContent, recordReview } from "../srs.repo";

describe("srs.repo decks", () => {
  let t: TestDb;
  beforeEach(() => {
    t = makeTestDb();
  });

  it("ensurePresetDecks tạo đúng 17 deck (6 vocab + 6 kanji + 5 ngữ pháp), idempotent", async () => {
    await ensurePresetDecks(t.q);
    await ensurePresetDecks(t.q); // lần 2 không tạo thêm
    const all = t.raw.prepare("SELECT category, COUNT(*) c FROM decks GROUP BY category").all();
    expect(all).toEqual([
      { category: "grammar", c: 5 },
      { category: "kanji", c: 6 },
      { category: "vocab", c: 6 },
    ]);
  });

  it("ensurePresetDecks bổ sung deck N3–N1 cho người dùng cũ, giữ deck đang có", async () => {
    t.raw.exec(`INSERT INTO decks (id, name, category, kind, level) VALUES
      (1,'N5 Từ vựng','vocab','jlpt_vocab','N5'),(2,'N4 Từ vựng','vocab','jlpt_vocab','N4'),
      (3,'Từ vựng đã lưu','vocab','bookmarks_vocab',NULL)`);
    await ensurePresetDecks(t.q);
    const vocab = await listDecks(t.q, "vocab");
    expect(vocab.map((d) => [d.id <= 3, d.name])).toEqual([
      [true, "N5 Từ vựng"],
      [true, "N4 Từ vựng"],
      [false, "N3 Từ vựng"],
      [false, "N2 Từ vựng"],
      [false, "N1 Từ vựng"],
      [true, "Từ vựng đã lưu"],
    ]);
  });

  it("listDecks lọc theo category", async () => {
    await ensurePresetDecks(t.q);
    const vocab = await listDecks(t.q, "vocab");
    const kanji = await listDecks(t.q, "kanji");
    expect(vocab).toHaveLength(6);
    expect(kanji).toHaveLength(6);
    expect(vocab.every((d) => d.category === "vocab")).toBe(true);
  });
});

async function introduce(t: TestDb, deckId: number, n: number) {
  for (const c of await getNewCards(t.q, deckId, n)) await saveNewCard(t.q, c);
}

function seedVocab(t: TestDb) {
  t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
    (1,'食べる','たべる','taberu','N5',1),
    (2,'飲む','のむ','nomu','N5',1),
    (3,'持つ','もつ','motsu','N4',0)`);
}

describe("srs.repo introduce + counts", () => {
  let t: TestDb;
  let n5VocabId: number;
  beforeEach(async () => {
    t = makeTestDb();
    seedVocab(t);
    await ensurePresetDecks(t.q);
    const d = await listDecks(t.q, "vocab");
    n5VocabId = d.find((x) => x.level === "N5")!.id;
  });

  it("getNewCards: 2 thẻ/mục (recognition+production), tôn trọng limit, chưa ghi vào DB", async () => {
    const created = await getNewCards(t.q, n5VocabId, 1); // 1 mục mới
    expect(created).toHaveLength(2);
    expect(new Set(created.map((c) => c.direction))).toEqual(
      new Set(["recognition", "production"]),
    );
    const total = t.raw.prepare("SELECT COUNT(*) c FROM cards").get() as { c: number };
    expect(total.c).toBe(0);
    expect((await getDeckCounts(t.q, n5VocabId, 10)).newRemaining).toBe(2);
  });

  it("chấm lần đầu mới tính là đã học; chiều còn lại của mục đó chuyển sang cần ôn", async () => {
    const [card, other] = await getNewCards(t.q, n5VocabId, 2);
    const again = await recordReview(t.q, card, "again");
    expect(again.id).toBeGreaterThan(0);
    expect(await getDeckCounts(t.q, n5VocabId, 10)).toEqual({ due: 2, newRemaining: 1 }); // thẻ vừa quên + chiều còn lại
    await recordReview(t.q, again, "good");
    await recordReview(t.q, other, "good");
    expect(t.raw.prepare("SELECT COUNT(*) c, MIN(repetitions) r FROM cards").get()).toEqual({ c: 2, r: 1 });
    expect(t.raw.prepare("SELECT COUNT(*) c FROM reviews").get()).toEqual({ c: 3 });
  });

  it("mở app: thẻ bản cũ ghi sẵn mà chưa chấm thì về lại mới, mục đã chấm một chiều giữ nguyên", async () => {
    await introduce(t, n5VocabId, 2);
    const [card] = await getDueCards(t.q, n5VocabId, 1);
    await recordReview(t.q, card, "good");
    await ensurePresetDecks(t.q);
    expect(t.raw.prepare("SELECT DISTINCT item_id FROM cards").all()).toEqual([{ item_id: card.item_id }]);
    expect(await getDeckCounts(t.q, n5VocabId, 10)).toEqual({ due: 1, newRemaining: 1 });
  });

  it("getNewCards không lặp mục đã có thẻ", async () => {
    await introduce(t, n5VocabId, 1);
    await introduce(t, n5VocabId, 1); // mục kế, không trùng
    const items = t.raw
      .prepare("SELECT DISTINCT item_id FROM cards ORDER BY item_id")
      .all() as { item_id: number }[];
    expect(items.map((x) => x.item_id)).toEqual([1, 2]);
  });

  it("getDeckCounts: due = thẻ đến hạn; newRemaining theo pool & limit ngày", async () => {
    // N5 vocab pool = {1,2}. Chưa có thẻ nào.
    const before = await getDeckCounts(t.q, n5VocabId, 10);
    expect(before.due).toBe(0);
    expect(before.newRemaining).toBe(2); // min(pool=2, limit=10)

    await introduce(t, n5VocabId, 2); // giới thiệu cả 2 mục hôm nay
    const after = await getDeckCounts(t.q, n5VocabId, 10);
    expect(after.due).toBe(4); // 2 mục × 2 thẻ, due = now
    expect(after.newRemaining).toBe(0); // pool cạn
  });
});

describe("srs.repo due/content/review", () => {
  let t: TestDb;
  let deckId: number;
  beforeEach(async () => {
    t = makeTestDb();
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
      (1,'食べる','たべる','taberu','N5',1)`);
    t.raw.exec(`INSERT INTO senses (word_id, part_of_speech, gloss_en, gloss_vi, order_idx) VALUES
      (1,'v1','to eat','ăn',0)`);
    t.raw.exec(`INSERT INTO sentences (id, jp_text, furigana, translation_en, translation_vi, source) VALUES
      (1,'パンを食べる。',NULL,'I eat bread.',NULL,'tatoeba:2'),
      (2,'ご飯を食べる。','ご{飯|はん}を{食|た}べる。','I eat rice.','Tôi ăn cơm.','tatoeba:1')`);
    t.raw.exec(`INSERT INTO sentence_words (sentence_id, word_id) VALUES (1,1),(2,1)`);
    await ensurePresetDecks(t.q);
    deckId = (await listDecks(t.q, "vocab")).find((d) => d.level === "N5")!.id;
    await introduce(t, deckId, 1);
  });

  it("getDueCards trả thẻ đến hạn của deck", async () => {
    const due = await getDueCards(t.q, deckId, 10);
    expect(due.length).toBe(2); // 1 mục × 2 chiều, due = now
    expect(due[0].deck_id).toBe(deckId);
  });

  it("getCardContent (word) trả japanese/reading/meaning + ví dụ (ưu tiên gloss_vi)", async () => {
    const due = await getDueCards(t.q, deckId, 10);
    const content = await getCardContent(t.q, due[0]);
    expect(content.japanese).toBe("食べる");
    expect(content.reading).toBe("たべる");
    expect(content.meaning).toBe("ăn");
    expect(content.exampleJp).toBe("ご飯を食べる。");
    expect(content.exampleVi).toBe("Tôi ăn cơm."); // câu đã dịch đứng trước
  });

  it("getCardContent (kanji): đủ âm On/Kun và câu ví dụ", async () => {
    t.raw.exec(`INSERT INTO kanji (id, literal, on_readings, kun_readings, jlpt_level) VALUES (900,'力','リョク','ちから','N4');
      INSERT INTO words (id, headword, reading_kana, is_common) VALUES (901,'協力','きょうりょく',1);
      INSERT INTO kanji_words (kanji_id, word_id) VALUES (900,901);
      INSERT INTO sentences (id, jp_text, translation_vi) VALUES (900,'協力します。','Tôi sẽ hợp tác.');
      INSERT INTO sentence_words (sentence_id, word_id) VALUES (900,901)`);
    const [card] = await getDueCards(t.q, deckId, 1);
    expect(await getCardContent(t.q, { ...card, item_type: "kanji", item_id: 900 })).toMatchObject({
      reading: "リョク / ちから", exampleJp: "協力します。", exampleVi: "Tôi sẽ hợp tác.", level: "N4",
    });
  });

  it("recordReview trả thẻ mang lịch mới: quên rồi nhớ lại thì tính từ đầu", async () => {
    t.raw.exec("UPDATE cards SET interval_days = 30, repetitions = 5");
    const [card] = await getDueCards(t.q, deckId, 1);
    const again = await recordReview(t.q, card, "again");
    const good = await recordReview(t.q, again, "good");
    expect(good).toMatchObject({ interval_days: 2, repetitions: 1, lapses: 1 });
    expect(t.raw.prepare("SELECT interval_days, repetitions, lapses, due FROM cards WHERE id = ?").get(card.id)).toEqual({
      interval_days: 2, repetitions: 1, lapses: 1, due: good.due,
    });
  });

  it("deck đã lưu: bỏ lưu thì thẻ không còn đến hạn, lưu lại thì học tiếp", async () => {
    const saved = (await listDecks(t.q, "vocab")).find((d) => d.kind === "bookmarks_vocab")!.id;
    const save = () => t.raw.exec("INSERT INTO bookmarks (item_type, item_id) VALUES ('word', 1)");
    const due = async () => [(await getDueCards(t.q, saved, 10)).length, (await getDeckCounts(t.q, saved, 0)).due];
    save();
    await introduce(t, saved, 10);
    expect(await due()).toEqual([2, 2]);
    t.raw.exec("DELETE FROM bookmarks");
    expect(await due()).toEqual([0, 0]);
    save();
    expect(await due()).toEqual([2, 2]);
  });

  it("deck JLPT: từ bị rút khỏi cấp thì thẻ không còn đến hạn", async () => {
    const [{ item_id }] = await getDueCards(t.q, deckId, 1);
    t.raw.exec(`UPDATE words SET jlpt_level = NULL WHERE id = ${item_id}`);
    expect(await getDueCards(t.q, deckId, 10)).toEqual([]);
    expect((await getDeckCounts(t.q, deckId, 0)).due).toBe(0);
  });

  it("recordReview good: cập nhật card + ghi 1 dòng reviews", async () => {
    const due = await getDueCards(t.q, deckId, 10);
    await recordReview(t.q, due[0], "good");
    const card = t.raw.prepare("SELECT repetitions, interval_days FROM cards WHERE id = ?").get(due[0].id) as { repetitions: number; interval_days: number };
    expect(card.repetitions).toBe(1);
    expect(card.interval_days).toBe(2);
    const rev = t.raw.prepare("SELECT COUNT(*) c FROM reviews WHERE card_id = ?").get(due[0].id) as { c: number };
    expect(rev.c).toBe(1);
  });
});
