import { GLOSS_IS_EN } from "./words.repo";
import type { Queryable } from "./queryable";
import type { KanjiDetail, Sentence, KanjiSummary, WordSummary } from "../shared/types";

const SUMMARY_COLS =
  "id, literal, meaning_en, meaning_vi, han_viet, jlpt_level, stroke_count";

export async function searchKanji(
  db: Queryable,
  query: string,
): Promise<KanjiSummary[]> {
  const q = query.trim().normalize("NFC");
  if (!q) return [];
  // LIKE chỉ bỏ qua hoa/thường với ASCII: "đạo" không khớp "Đạo" → thử thêm dạng viết hoa chữ đầu.
  const cap = q[0].toLocaleUpperCase("vi") + q.slice(1);
  return db.select<KanjiSummary>(
    `SELECT ${SUMMARY_COLS} FROM kanji
     WHERE literal = ? OR meaning_en LIKE ? OR meaning_vi LIKE ?
        OR han_viet LIKE ? OR han_viet LIKE ?
     -- Trùng trọn một âm Hán-Việt ("vi" → 微 Vi, Vy) đứng trước chữ chỉ chứa cụm đó ("việc").
     ORDER BY COALESCE(', ' || han_viet || ',' LIKE ? OR ', ' || han_viet || ',' LIKE ?, 0) DESC,
              jlpt_level IS NULL, jlpt_level DESC, stroke_count LIMIT 50`,
    [q, `%${q}%`, `%${q}%`, `%${q}%`, `%${cap}%`, `%, ${q},%`, `%, ${cap},%`],
  );
}

export async function listByLevel(
  db: Queryable,
  level: string,
): Promise<KanjiSummary[]> {
  return db.select<KanjiSummary>(
    `SELECT ${SUMMARY_COLS} FROM kanji
     WHERE jlpt_level = ? ORDER BY stroke_count, literal`,
    [level],
  );
}

export async function getKanjiDetail(
  db: Queryable,
  id: number,
): Promise<KanjiDetail | null> {
  const rows = await db.select<Omit<KanjiDetail, "words" | "strokes"> & { strokes: string | null }>(
    `SELECT id, literal, meaning_en, meaning_vi, han_viet, jlpt_level,
            stroke_count, radical, on_readings, kun_readings, strokes
     FROM kanji WHERE id = ?`,
    [id],
  );
  const k = rows[0];
  if (!k) return null;
  const words = await db.select<WordSummary>(
    `SELECT w.id, w.headword, w.reading_kana, w.jlpt_level, w.is_common,
       (SELECT COALESCE(gloss_vi, gloss_en) FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1) AS gloss, ${GLOSS_IS_EN} AS gloss_is_en
     FROM words w JOIN kanji_words kw ON kw.word_id = w.id
     WHERE kw.kanji_id = ?
     ORDER BY w.is_common DESC, w.freq_rank IS NULL, w.freq_rank ASC, length(w.headword) ASC
     LIMIT 15`,
    [id],
  );
  return { ...k, strokes: k.strokes ? (JSON.parse(k.strokes) as string[]) : null, words };
}

/** Các chữ Hán có trong một từ, theo thứ tự xuất hiện. */
export async function getWordKanji(db: Queryable, wordId: number): Promise<KanjiSummary[]> {
  return db.select<KanjiSummary>(
    `SELECT ${SUMMARY_COLS} FROM kanji
     WHERE id IN (SELECT kanji_id FROM kanji_words WHERE word_id = ?)
     ORDER BY instr((SELECT headword FROM words WHERE id = ?), literal)`,
    [wordId, wordId],
  );
}

/** 1 câu ví dụ có viết chữ này, bỏ câu viết từ đó bằng số hay kana: "７つ" (ưu tiên câu có nghĩa Việt, từ thông dụng, câu ngắn). */
export async function getKanjiExample(
  db: Queryable,
  kanjiId: number,
): Promise<Sentence | null> {
  const rows = await db.select<Sentence>(
    `SELECT s.id, s.jp_text, s.furigana, s.translation_en, s.translation_vi
     FROM kanji_words kw
     JOIN words w ON w.id = kw.word_id
     JOIN sentence_words sw ON sw.word_id = w.id
     JOIN sentences s ON s.id = sw.sentence_id
     JOIN kanji k ON k.id = kw.kanji_id AND instr(s.jp_text, k.literal)
     WHERE kw.kanji_id = ?
     ORDER BY s.translation_vi IS NULL, w.is_common DESC, w.freq_rank IS NULL, w.freq_rank, length(w.headword), length(s.jp_text)
     LIMIT 1`,
    [kanjiId],
  );
  return rows[0] ?? null;
}
