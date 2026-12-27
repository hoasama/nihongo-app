import { toHiragana } from "wanakana";
import type { JlptLevel } from "./jlptLevels";
import type { WordRecord } from "./parseJmdict";

export interface OpenJlptExample {
  ja: string;
  en: string | null;
  furigana: string | null;
  tatoeba_id: number | null;
}

export interface OpenJlptEntry {
  word: string;
  reading: string;
  level: JlptLevel;
  jmdict_id: number | null;
  examples: OpenJlptExample[];
}

const KEPT_LEVELS = new Set<string>(["N5", "N4", "N3", "N2", "N1"]);

/**
 * Parse file vocab OpenJLPT (mảng JSON theo cấp, vd data/json/vocab/n5.json).
 * Giữ entry có word+reading và cấp N5–N1; chuẩn hoá examples (field thiếu → null).
 * Nguồn: evanclan/OpenJLPT (CC BY-SA 4.0) — ví dụ gốc từ Tatoeba (CC BY).
 */
export function parseOpenJlpt(json: string): OpenJlptEntry[] {
  const arr = JSON.parse(json) as unknown[];
  const out: OpenJlptEntry[] = [];
  for (const raw of arr) {
    const e = raw as Record<string, unknown>;
    const word = typeof e.word === "string" ? e.word : "";
    const reading = typeof e.reading === "string" ? e.reading : "";
    const level = e.level;
    if (!word || !reading) continue;
    if (typeof level !== "string" || !KEPT_LEVELS.has(level)) continue;

    const rawExamples = Array.isArray(e.examples) ? e.examples : [];
    const examples: OpenJlptExample[] = [];
    for (const rx of rawExamples) {
      const x = rx as Record<string, unknown>;
      const ja = typeof x.ja === "string" ? x.ja : "";
      if (!ja) continue;
      examples.push({
        ja,
        en: typeof x.en === "string" ? x.en : null,
        furigana: typeof x.furigana === "string" ? x.furigana : null,
        tatoeba_id: typeof x.tatoeba_id === "number" ? x.tatoeba_id : null,
      });
    }

    out.push({ word, reading, level: level as JlptLevel, jmdict_id: typeof e.jmdict_id === "number" ? e.jmdict_id : null, examples });
  }
  return out;
}

const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

/**
 * Tìm mục JMdict của từng từ OpenJLPT theo jmdict_id, không theo cách viết: nguồn ghi する, JMdict ghi 為る.
 * Từ có trong `homonyms` thì dùng mục ghi ở đó, vì nguồn trỏ sai vài từ (せっけん → 節倹).
 * `entries` xếp N5 → N1: một mục nằm ở nhiều cấp thì nhận cấp thấp nhất.
 * `kanaForm`: cách viết nên hiện thay headword của JMdict khi chữ Hán ít dùng (為る → する, ９日 → 九日).
 */
export function matchJlpt(words: WordRecord[], entries: OpenJlptEntry[], homonyms: Map<number, { headword: string }>) {
  const byId = new Map(words.map((w) => [w.ent_seq, w]));
  const byForm = new Map(words.map((w) => [`${w.headword}|${w.reading_kana}`, w.ent_seq]));
  const listed = new Map<string, number[]>();
  for (const [id, h] of homonyms) if (byId.has(id)) listed.set(h.headword, [...(listed.get(h.headword) ?? []), id]);

  const levels = new Map<number, JlptLevel>();
  const idOf = new Map<OpenJlptEntry, number>(); // mục nhận câu ví dụ
  const written = new Map<number, string[]>();
  for (const e of entries) {
    const own = e.jmdict_id !== null && byId.has(e.jmdict_id) ? e.jmdict_id : byForm.get(`${e.word}|${e.reading}`);
    const ids = listed.get(e.word) ?? (own === undefined ? [] : [own]);
    if (!ids.length) continue;
    idOf.set(e, ids[0]);
    for (const id of ids) {
      if (!levels.has(id)) levels.set(id, e.level);
      written.set(id, [...(written.get(id) ?? []), e.word]);
    }
  }

  const kanaForm = new Map<number, string>();
  for (const [id, forms] of written) {
    const w = byId.get(id)!;
    if (KANA_ONLY.test(w.headword)) continue;
    const kana = forms
      .map((f) => (f.endsWith("する") && !w.reading_kana.endsWith("する") ? f.slice(0, -2) : f))
      .find((f) => KANA_ONLY.test(f) && toHiragana(f) === toHiragana(w.reading_kana));
    if (kana && (w.usually_kana || !w.common_kanji)) kanaForm.set(id, kana);
    else if (/[０-９]/.test(w.headword)) kanaForm.set(id, forms[0]);
  }
  return { levels, idOf, kanaForm };
}

/**
 * OpenJLPT đôi khi ghi số mục từ JMdict thay cho cách đọc: "{前|#1392580}" → "{前|まえ}".
 * Không có mục từ đó thì bỏ furigana của chữ ấy.
 */
export function resolveFurigana(furigana: string, readingById: Map<number, string>): string {
  return furigana.replace(/\{([^|{}]+)\|#(\d+)\}/g, (_, base: string, id: string) => {
    const reading = readingById.get(Number(id));
    return reading ? `{${base}|${reading}}` : base;
  });
}

export interface OpenJlptKanji {
  character: string;
  level: JlptLevel;
}

/**
 * Parse file kanji OpenJLPT (data/json/kanji/n5.json...). Chỉ cần character + level
 * để gắn jlpt_level cho bảng kanji (các trường khác đã có từ KANJIDIC2).
 */
export function parseOpenJlptKanji(json: string): OpenJlptKanji[] {
  const arr = JSON.parse(json) as unknown[];
  const out: OpenJlptKanji[] = [];
  for (const raw of arr) {
    const e = raw as Record<string, unknown>;
    const character = typeof e.character === "string" ? e.character : "";
    const level = e.level;
    if (!character) continue;
    if (typeof level !== "string" || !KEPT_LEVELS.has(level)) continue;
    out.push({ character, level: level as JlptLevel });
  }
  return out;
}
