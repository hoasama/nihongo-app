// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { makeTestDb, type TestDb } from "./makeTestDb";
import { searchWords, getWordDetail, listBookmarkedWords, listConjugatableWords } from "../words.repo";

function seed(t: TestDb) {
  t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
    (1,'食べる','たべる','taberu','N5',1),
    (2,'持つ','もつ','motsu','N4',0)`);
  t.raw.exec(`INSERT INTO senses (word_id, part_of_speech, gloss_en, gloss_vi, order_idx) VALUES
    (1,'v1','to eat','ăn',0),
    (2,'v5t','to hold','cầm',0)`);
  t.raw.exec(`INSERT INTO words_fts (headword, reading_kana, reading_romaji, gloss_en, gloss_vi, word_id) VALUES
    ('食べる','たべる','taberu','to eat','ăn',1),
    ('持つ','もつ','motsu','to hold','cầm',2)`);
  t.raw.exec(`INSERT INTO sentences (id, jp_text, furigana, translation_en, source) VALUES
    (1,'私はご飯を食べる。','{私|わたし}はご{飯|はん}を{食|た}べる。','I eat rice.','tatoeba:1')`);
  t.raw.exec(`INSERT INTO sentence_words (sentence_id, word_id) VALUES (1,1)`);
}

describe("words.repo", () => {
  let t: TestDb;
  beforeEach(() => {
    t = makeTestDb();
    seed(t);
  });

  it("searchWords tìm theo romaji prefix", async () => {
    const res = await searchWords(t.q, "tabe");
    expect(res.map((w) => w.headword)).toContain("食べる");
  });

  it("searchWords lọc theo cấp JLPT", async () => {
    const all = await searchWords(t.q, "mo");
    expect(all.some((w) => w.headword === "持つ")).toBe(true);
    const n5 = await searchWords(t.q, "mo", "N5");
    expect(n5.some((w) => w.headword === "持つ")).toBe(false);
  });

  it("getWordDetail trả chi tiết kèm senses + câu ví dụ (có furigana + dịch)", async () => {
    const d = await getWordDetail(t.q, 1);
    expect(d?.headword).toBe("食べる");
    expect(d?.senses[0].gloss_vi).toBe("ăn");
    expect(d?.sentences[0].jp_text).toContain("食べる");
    expect(d?.sentences[0].furigana).toContain("{食|た}");
    expect(d?.sentences[0].translation_en).toBe("I eat rice.");
  });

  it("searchWords tìm tiếng Việt có dấu, không lẫn nghĩa tiếng Anh 'an'", async () => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
      (3,'安','あん','an',NULL,0)`);
    t.raw.exec(`INSERT INTO words_fts (headword, reading_kana, reading_romaji, gloss_en, gloss_vi, word_id) VALUES
      ('安','あん','an','an easy thing',NULL,3)`);
    const res = await searchWords(t.q, "ăn".normalize("NFD"));
    expect(res.map((w) => w.headword)).toEqual(["食べる"]);
    expect(res[0].gloss).toBe("ăn");
  });

  it.each(["食べる。", "to, eat?", "eat/to", "taberu's", "ăn!", "「食べる」"])("searchWords bỏ qua dấu câu: %s", async (kw) => {
    t.raw.exec("UPDATE words_fts SET gloss_en = 'to eat s' WHERE word_id = 1");
    expect((await searchWords(t.q, kw)).map((w) => w.headword)).toEqual(["食べる"]);
  });

  it.each(["AND", "OR", "NOT", "NEAR", "?!", "'", "\""])("searchWords không lỗi với từ khoá %s", async (kw) => {
    expect(await searchWords(t.q, kw)).toEqual([]);
  });

  it("searchWords: khớp trọn nghĩa đứng trước từ thông dụng chỉ chứa từ khoá", async () => {
    t.raw.exec("UPDATE words SET is_common = 0");
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, is_common, freq_rank) VALUES
      (3,'食堂','しょくどう','shokudou',1,1), (4,'喰う','くう','kuu',1,2)`);
    t.raw.exec(`INSERT INTO senses (word_id, gloss_en, gloss_vi, order_idx) VALUES
      (3,'dining hall to eat in','nhà ăn, căng tin',0), (4,'to bite',NULL,0), (4,'to devour; to eat',NULL,1)`);
    t.raw.exec(`INSERT INTO words_fts (headword, reading_kana, reading_romaji, gloss_en, gloss_vi, word_id) VALUES
      ('食堂','しょくどう','shokudou','dining hall to eat in','nhà ăn, căng tin',3),
      ('喰う','くう','kuu','to bite; to devour; to eat',NULL,4)`);
    const heads = async (q: string) => (await searchWords(t.q, q)).map((w) => w.headword);
    expect(await heads("ăn")).toEqual(["食べる", "食堂"]);
    expect(await heads("eat")).toEqual(["食べる", "喰う", "食堂"]);
    expect(await heads("to eat")).toEqual(["食べる", "喰う", "食堂"]);
    expect(await heads("Taberu")).toEqual(["食べる"]);
  });

  it("noun_nai: chỉ danh từ + ない, không nhầm 少ない hay 切ない", async () => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, jlpt_level, is_common) VALUES
      (3,'違い','ちがい',NULL,1), (4,'違いない','ちがいない','N3',1), (5,'少','しょう',NULL,1), (6,'少ない','すくない','N3',1),
      (7,'切','せつ',NULL,1), (8,'切ない','せつない','N3',1)`);
    t.raw.exec(`INSERT INTO senses (word_id, part_of_speech, gloss_en, order_idx) VALUES
      (3,'&n;','difference',0), (4,'&adj-i;','sure',0), (5,'&n;','few',0), (6,'&adj-i;','few',0),
      (7,'&adj-na;,&n;','earnest',0), (8,'&adj-i;','painful',0)`);
    const pool = await listConjugatableWords(t.q, "N3", "adj");
    expect(pool.map((w) => [w.headword, w.noun_nai])).toEqual([["違いない", 1], ["少ない", 0], ["切ない", 0]]);
    expect((await getWordDetail(t.q, 4))?.noun_nai).toBe(1);
    expect((await getWordDetail(t.q, 1))?.noun_nai).toBe(0);
  });

  it("listBookmarkedWords: tìm bằng chữ, kana, romaji hoặc nghĩa", async () => {
    t.raw.exec("INSERT INTO bookmarks (item_type, item_id) VALUES ('word', 1), ('word', 2)");
    for (const kw of ["食べ", "たべ", " Taberu ", "ĂN"])
      expect((await listBookmarkedWords(t.q, "all", kw)).map((w) => w.headword)).toEqual(["食べる"]);
    expect(await listBookmarkedWords(t.q)).toHaveLength(2);
    expect(await listBookmarkedWords(t.q, "all", "zzz")).toEqual([]);
  });

  it("gloss_is_en đánh dấu từ chưa có nghĩa tiếng Việt", async () => {
    expect((await searchWords(t.q, "taberu"))[0].gloss_is_en).toBe(0);
    t.raw.exec("UPDATE senses SET gloss_vi = NULL WHERE word_id = 1");
    expect((await searchWords(t.q, "taberu"))[0]).toMatchObject({ gloss: "to eat", gloss_is_en: 1 });
  });

  it("getWordDetail trả null khi không tồn tại", async () => {
    expect(await getWordDetail(t.q, 999)).toBeNull();
  });

  it("searchWords ưu tiên từ thông dụng lên trước", async () => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
      (10,'先生','せんせい','sensei',NULL,1),
      (11,'先制','せんせい','sensei',NULL,0)`);
    t.raw.exec(`INSERT INTO words_fts (headword, reading_kana, reading_romaji, gloss_en, gloss_vi, word_id) VALUES
      ('先生','せんせい','sensei','teacher',NULL,10),
      ('先制','せんせい','sensei','preemption',NULL,11)`);
    const res = await searchWords(t.q, "sensei");
    expect(res[0].headword).toBe("先生");
  });
});
