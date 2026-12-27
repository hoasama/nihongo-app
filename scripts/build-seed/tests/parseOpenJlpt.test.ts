// @vitest-environment node
import { describe, it, expect } from "vitest";
import { matchJlpt, parseOpenJlpt, parseOpenJlptKanji, resolveFurigana } from "../src/parseOpenJlpt";
import type { WordRecord } from "../src/parseJmdict";

describe("parseOpenJlpt", () => {
  it("parse entry: word/reading/level + examples (ja/en/furigana/tatoeba_id)", () => {
    const json = JSON.stringify([
      {
        word: "会う",
        reading: "あう",
        level: "N5",
        examples: [
          {
            ja: "また会いましょう。",
            furigana: "また{会|あ}いましょう。",
            en: "Let's meet again.",
            tatoeba_id: 123,
          },
        ],
      },
      { word: "青", reading: "あお", level: "N5", examples: [] },
    ]);
    const recs = parseOpenJlpt(json);
    expect(recs).toHaveLength(2);
    expect(recs[0].word).toBe("会う");
    expect(recs[0].reading).toBe("あう");
    expect(recs[0].level).toBe("N5");
    expect(recs[0].examples[0].ja).toBe("また会いましょう。");
    expect(recs[0].examples[0].en).toBe("Let's meet again.");
    expect(recs[0].examples[0].furigana).toBe("また{会|あ}いましょう。");
    expect(recs[0].examples[0].tatoeba_id).toBe(123);
    expect(recs[1].examples).toHaveLength(0);
  });

  it("bỏ qua entry thiếu word hoặc reading", () => {
    const json = JSON.stringify([
      { word: "", reading: "あ", level: "N5", examples: [] },
      { word: "犬", reading: "", level: "N5", examples: [] },
    ]);
    expect(parseOpenJlpt(json)).toHaveLength(0);
  });

  it("giữ cấp N5–N1, bỏ cấp lạ", () => {
    const json = JSON.stringify([
      { word: "会う", reading: "あう", level: "N5", examples: [] },
      { word: "難解", reading: "なんかい", level: "N1", examples: [] },
      { word: "謎", reading: "なぞ", level: "N0", examples: [] },
    ]);
    const recs = parseOpenJlpt(json);
    expect(recs.map((r) => r.level)).toEqual(["N5", "N1"]);
  });

  it("chuẩn hoá example thiếu field (en/furigana/tatoeba_id = null)", () => {
    const json = JSON.stringify([
      {
        word: "本",
        reading: "ほん",
        level: "N5",
        examples: [{ ja: "本を読む。" }],
      },
    ]);
    const recs = parseOpenJlpt(json);
    expect(recs[0].examples[0].ja).toBe("本を読む。");
    expect(recs[0].examples[0].en).toBeNull();
    expect(recs[0].examples[0].furigana).toBeNull();
    expect(recs[0].examples[0].tatoeba_id).toBeNull();
  });
});

it("resolveFurigana: đổi số mục từ JMdict thành cách đọc, không có mục từ thì bỏ furigana", () => {
  const readings = new Map([[1392580, "まえ"]]);
  expect(resolveFurigana("{寝|ね}る{前|#1392580}に", readings)).toBe("{寝|ね}る{前|まえ}に");
  expect(resolveFurigana("{妻|#1}は", readings)).toBe("妻は");
});

describe("matchJlpt", () => {
  const w = (ent_seq: number, headword: string, reading_kana: string, x: Partial<WordRecord> = {}): WordRecord =>
    ({ ent_seq, headword, reading_kana, senses: [], is_common: true, freq_rank: 1, usually_kana: false, common_kanji: false, ...x });
  const e = (word: string, reading: string, level: "N5" | "N1", jmdict_id: number | null = null) => ({ word, reading, level, jmdict_id, examples: [] });
  const words = [
    w(1, "為る", "する", { usually_kana: true }),
    w(2, "下手", "へた"),
    w(3, "下手", "したて"),
    w(4, "本当", "ほんとう", { common_kanji: true }),
    w(5, "節倹", "せっけん"),
    w(6, "石鹸", "せっけん", { usually_kana: true }),
    w(7, "９日", "ここのか"),
  ];
  const entries = [
    e("する", "する", "N5", 1), e("下手", "へた", "N5", 2), e("ほんとう", "ほんとう", "N5", 4), e("せっけん", "せっけん", "N5", 5),
    e("九日", "ここのか", "N5", 7), e("本当", "ほんとう", "N1", null), e("無", "む", "N1", 99),
  ];
  const { levels, idOf, kanaForm } = matchJlpt(words, entries, new Map([[6, { headword: "せっけん" }]]));

  it("gán cấp theo jmdict_id, không gán cho từ cùng chữ khác âm; homonyms sửa id sai; cấp thấp thắng", () => {
    expect([...levels].sort()).toEqual([[1, "N5"], [2, "N5"], [4, "N5"], [6, "N5"], [7, "N5"]]);
    expect(entries.map((x) => idOf.get(x))).toEqual([1, 2, 4, 6, 7, 4, undefined]);
  });

  it("hiện kana khi chữ Hán ít dùng, giữ chữ Hán thông dụng", () => {
    expect([...kanaForm]).toEqual([[1, "する"], [6, "せっけん"], [7, "九日"]]);
  });
});

describe("parseOpenJlptKanji", () => {
  it("lấy character + level, giữ N5–N1, bỏ cấp lạ", () => {
    const json = JSON.stringify([
      { character: "日", level: "N5", strokes: 4 },
      { character: "持", level: "N4", strokes: 9 },
      { character: "鬱", level: "N1", strokes: 29 },
      { character: "謎", level: "N0", strokes: 17 },
    ]);
    const recs = parseOpenJlptKanji(json);
    expect(recs).toHaveLength(3);
    expect(recs[2]).toEqual({ character: "鬱", level: "N1" });
    expect(recs[0]).toEqual({ character: "日", level: "N5" });
    expect(recs[1]).toEqual({ character: "持", level: "N4" });
  });

  it("bỏ entry thiếu character", () => {
    const json = JSON.stringify([{ character: "", level: "N5" }]);
    expect(parseOpenJlptKanji(json)).toHaveLength(0);
  });
});
