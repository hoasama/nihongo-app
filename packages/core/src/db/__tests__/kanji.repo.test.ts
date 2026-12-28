// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { makeTestDb, type TestDb } from "./makeTestDb";
import { searchKanji, listByLevel, getKanjiDetail, getKanjiExample, getWordKanji } from "../kanji.repo";

function seed(t: TestDb) {
  t.raw.exec(`INSERT INTO kanji (id, literal, grade, jlpt_level, stroke_count, radical, on_readings, kun_readings, meaning_en, meaning_vi, han_viet, strokes) VALUES
    (1,'日',1,'N5',4,'72','ニチ、ジツ','ひ','day; sun','ngày','Nhật, Nhựt','["M1,1","M2,2"]'),
    (2,'週',3,'N4',11,'162','シュウ','','week',NULL,'Chu',NULL)`);
  t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
    (1,'日曜日','にちようび','nichiyoubi','N5',1)`);
  t.raw.exec(`INSERT INTO kanji_words (kanji_id, word_id) VALUES (1,1)`);
}

describe("kanji.repo", () => {
  let t: TestDb;
  beforeEach(() => {
    t = makeTestDb();
    seed(t);
  });

  it("searchKanji theo literal", async () => {
    const r = await searchKanji(t.q, "日");
    expect(r[0]?.literal).toBe("日");
  });

  it("searchKanji theo nghĩa tiếng Anh", async () => {
    const r = await searchKanji(t.q, "day");
    expect(r.some((k) => k.literal === "日")).toBe(true);
  });

  it("searchKanji: chữ trùng trọn một âm Hán-Việt đứng trước chữ chỉ chứa cụm đó", async () => {
    t.raw.exec(`INSERT INTO kanji (id, literal, jlpt_level, stroke_count, meaning_vi, han_viet) VALUES
      (901, '仕', 'N5', 1, 'làm việc', 'Sĩ'), (902, '微', 'N1', 13, 'nhỏ', 'Vy, Vi'), (903, '握', NULL, 12, 'nắm', 'Ác')`);
    expect((await searchKanji(t.q, "vi")).map((k) => k.literal)).toEqual(["微", "仕"]);
    expect((await searchKanji(t.q, "ác"))[0].literal).toBe("握");
  });

  it("searchKanji theo âm Hán-Việt và nghĩa tiếng Việt (không phân biệt hoa thường)", async () => {
    expect((await searchKanji(t.q, "nhật")).map((k) => k.literal)).toEqual(["日"]);
    expect((await searchKanji(t.q, "ngày")).map((k) => k.literal)).toEqual(["日"]);
    expect((await searchKanji(t.q, "chu"))[0]?.han_viet).toBe("Chu");
    t.raw.exec(`INSERT INTO kanji (id, literal, jlpt_level, han_viet) VALUES (3,'道','N5','Đạo')`);
    expect((await searchKanji(t.q, "đạo")).map((k) => k.literal)).toEqual(["道"]);
  });

  it("listByLevel lọc đúng cấp", async () => {
    const n5 = await listByLevel(t.q, "N5");
    expect(n5.map((k) => k.literal)).toEqual(["日"]);
  });

  it("getKanjiDetail kèm từ chứa kanji", async () => {
    const d = await getKanjiDetail(t.q, 1);
    expect(d?.on_readings).toContain("ニチ");
    expect(d?.words[0]?.headword).toBe("日曜日");
    expect(d?.strokes).toEqual(["M1,1", "M2,2"]);
    expect((await getKanjiDetail(t.q, 2))?.strokes).toBeNull();
  });

  it("getWordKanji: đúng chữ trong từ, theo thứ tự xuất hiện", async () => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana) VALUES (9,'週日','しゅうじつ')`);
    t.raw.exec(`INSERT INTO kanji_words (kanji_id, word_id) VALUES (1,9),(2,9)`);
    expect((await getWordKanji(t.q, 9)).map((k) => k.literal)).toEqual(["週", "日"]);
    expect((await getWordKanji(t.q, 1)).map((k) => k.literal)).toEqual(["日"]);
  });

  it("getKanjiDetail: từ chứa kanji sắp theo độ phổ biến như Tra từ", async () => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, is_common, freq_rank) VALUES
      (2,'日付変更線','ひづけへんこうせん',0,NULL),
      (3,'毎日','まいにち',1,5),
      (4,'日本','にほん',1,1)`);
    t.raw.exec(`INSERT INTO kanji_words (kanji_id, word_id) VALUES (1,2),(1,3),(1,4)`);
    const d = await getKanjiDetail(t.q, 1);
    // common có freq_rank trước, rồi common không rank, cuối là từ hiếm
    expect(d?.words.map((w) => w.headword)).toEqual(["日本", "毎日", "日曜日", "日付変更線"]);
  });

  it("getKanjiDetail trả null khi không có", async () => {
    expect(await getKanjiDetail(t.q, 999)).toBeNull();
  });

  it("getKanjiExample: chọn câu của từ thông dụng, câu ngắn nhất; null nếu không có", async () => {
    expect(await getKanjiExample(t.q, 1)).toBeNull();
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, jlpt_level, is_common) VALUES (2,'日',  'ひ','N5',0)`);
    t.raw.exec(`INSERT INTO kanji_words (kanji_id, word_id) VALUES (1,2)`);
    t.raw.exec(`INSERT INTO sentences (id, jp_text, furigana, translation_en) VALUES
      (1,'日曜日は休みです。',NULL,'Sunday off.'),(2,'日曜日です。',NULL,'It is Sunday.'),(3,'日が出る。',NULL,'The sun rises.'),(4,'にちよう。',NULL,'Sunday.')`);
    t.raw.exec(`INSERT INTO sentence_words (sentence_id, word_id) VALUES (1,1),(2,1),(3,2),(4,1)`);
    const s = await getKanjiExample(t.q, 1);
    expect(s?.id).toBe(2); // từ thông dụng (id 1) trước, trong đó câu ngắn nhất
  });
});
