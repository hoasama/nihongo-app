import type { Queryable } from "./queryable";
import type { Sense, Sentence, WordDetail, WordSummary } from "../shared/types";
import { POS_LIKE, type WordType } from "../shared/pos";

/** Điều kiện EXISTS lọc theo loại từ (khớp mã JMdict trong senses.part_of_speech). */
function posExists(type: WordType | undefined, params: unknown[]): string {
  if (!type || type === "all") return "";
  const pats = POS_LIKE[type];
  params.push(...pats);
  return `EXISTS (SELECT 1 FROM senses s WHERE s.word_id = w.id AND (${pats
    .map(() => "s.part_of_speech LIKE ?")
    .join(" OR ")}))`;
}

/** Chỉ giữ chữ (gồm kana/kanji, dấu) và số: dấu câu làm FTS5 báo lỗi cú pháp. */
function sanitizeFts(s: string): string {
  return s
    .normalize("NFC") // seed lưu NFC; một số bộ gõ gửi dấu tách rời (NFD)
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/** Điều kiện: một trong các nghĩa ngăn bởi ";" hoặc "," đúng bằng từ khoá (tham số dạng "%;từ khoá;%"; "to eat" khớp "eat"). */
const hasGloss = (col: string) =>
  `replace(';' || replace(replace(${col}, '; ', ';'), ', ', ';'), ';to ', ';') || ';' LIKE ?`;

export async function searchWords(
  db: Queryable,
  query: string,
  level?: string,
  type?: WordType,
): Promise<WordSummary[]> {
  const cleaned = sanitizeFts(query);
  if (!cleaned) return [];
  const match = cleaned
    .split(" ")
    .map((t) => `"${t}"*`) // ngoặc kép để AND/OR/NOT là từ thường
    .join(" ");
  const params: unknown[] = [match];
  let sql = `
    SELECT w.id, w.headword, w.reading_kana, w.jlpt_level, w.is_common,
      COALESCE(
        (SELECT gloss_vi FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1),
        (SELECT gloss_en FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1)
      ) AS gloss
    FROM words_fts
    JOIN words w ON w.id = words_fts.word_id
    WHERE words_fts MATCH ?`;
  if (level) {
    sql += " AND w.jlpt_level = ?";
    params.push(level);
  }
  const ex = posExists(type, params);
  if (ex) sql += " AND " + ex;
  // Ưu tiên: khớp trọn từ hoặc trọn một nghĩa ("ăn" → 食べる trước 食堂 "nhà ăn"), nghĩa đầu trước nghĩa phụ
  // → thông dụng → tần suất cao (nf nhỏ, null xuống cuối) → từ ngắn.
  const kw = cleaned.toLowerCase().replace(/^to /, "");
  sql += `
    ORDER BY CASE WHEN ? IN (w.headword, w.reading_kana, w.reading_romaji) THEN 0 ELSE COALESCE(
        (SELECT MIN(order_idx > 0) FROM senses WHERE word_id = w.id AND (${hasGloss("gloss_vi")} OR ${hasGloss("gloss_en")})),
        2) END,
      w.is_common DESC, w.freq_rank IS NULL, w.freq_rank ASC, length(w.headword) ASC LIMIT 50`;
  params.push(kw, `%;${kw};%`, `%;${kw};%`);
  return db.select<WordSummary>(sql, params);
}

/** Duyệt từ theo cấp (không cần từ khoá) để làm danh sách chọn ở cột trái. */
export async function listWords(
  db: Queryable,
  level?: string,
  type?: WordType,
  limit = 300,
): Promise<WordSummary[]> {
  const params: unknown[] = [];
  const conds: string[] = [];
  if (level) {
    conds.push("w.jlpt_level = ?");
    params.push(level);
  }
  const ex = posExists(type, params);
  if (ex) conds.push(ex);
  let sql = `
    SELECT w.id, w.headword, w.reading_kana, w.jlpt_level, w.is_common,
      COALESCE(
        (SELECT gloss_vi FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1),
        (SELECT gloss_en FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1)
      ) AS gloss
    FROM words w`;
  if (conds.length) sql += " WHERE " + conds.join(" AND ");
  sql +=
    " ORDER BY w.is_common DESC, w.freq_rank IS NULL, w.freq_rank ASC, length(w.headword) ASC LIMIT ?";
  params.push(limit);
  return db.select<WordSummary>(sql, params);
}

export interface ConjugatableWord {
  id: number;
  headword: string;
  reading_kana: string;
  gloss: string | null;
  /** part_of_speech của các nghĩa, nối bằng "|" (theo thứ tự nghĩa) */
  pos: string;
}

/**
 * Động từ (kind "verb") hoặc tính từ い/な ("adj") thông dụng của một cấp JLPT,
 * làm vốn từ cho phần luyện chia thể.
 */
export async function listConjugatableWords(
  db: Queryable,
  level: string,
  kind: "verb" | "adj",
): Promise<ConjugatableWord[]> {
  const pats = kind === "verb" ? POS_LIKE.v : [...POS_LIKE["adj-i"], ...POS_LIKE["adj-na"]];
  return db.select<ConjugatableWord>(
    `SELECT w.id, w.headword, w.reading_kana,
       (SELECT COALESCE(gloss_vi, gloss_en) FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1) AS gloss,
       (SELECT group_concat(part_of_speech, '|') FROM (SELECT part_of_speech FROM senses WHERE word_id = w.id ORDER BY order_idx)) AS pos
     FROM words w
     WHERE w.jlpt_level = ? AND w.is_common = 1
       AND EXISTS (SELECT 1 FROM senses s WHERE s.word_id = w.id AND (${pats.map(() => "s.part_of_speech LIKE ?").join(" OR ")}))
     ORDER BY w.freq_rank IS NULL, w.freq_rank, w.id`,
    [level, ...pats],
  );
}

/** Các từ đã đánh dấu yêu thích (bookmark), mới nhất trước. */
export async function listBookmarkedWords(
  db: Queryable,
  type?: WordType,
): Promise<WordSummary[]> {
  const params: unknown[] = [];
  let sql = `SELECT w.id, w.headword, w.reading_kana, w.jlpt_level, w.is_common,
       COALESCE(
         (SELECT gloss_vi FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1),
         (SELECT gloss_en FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1)
       ) AS gloss
     FROM bookmarks b
     JOIN words w ON w.id = b.item_id
     WHERE b.item_type = 'word'`;
  const ex = posExists(type, params);
  if (ex) sql += " AND " + ex;
  sql += " ORDER BY b.created_at DESC, b.id DESC";
  return db.select<WordSummary>(sql, params);
}

export async function getWordDetail(
  db: Queryable,
  id: number,
): Promise<WordDetail | null> {
  const rows = await db.select<WordSummary & { reading_romaji: string | null }>(
    `SELECT id, headword, reading_kana, reading_romaji, jlpt_level, is_common
     FROM words WHERE id = ?`,
    [id],
  );
  const w = rows[0];
  if (!w) return null;
  const senses = await db.select<Sense>(
    `SELECT part_of_speech, gloss_en, gloss_vi FROM senses
     WHERE word_id = ? ORDER BY order_idx`,
    [id],
  );
  const sentences = await db.select<Sentence>(
    `SELECT s.id, s.jp_text, s.furigana, s.translation_en
     FROM sentences s JOIN sentence_words sw ON sw.sentence_id = s.id
     WHERE sw.word_id = ? LIMIT 5`,
    [id],
  );
  return { ...w, senses, sentences };
}
