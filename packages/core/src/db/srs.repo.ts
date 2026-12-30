import type { Queryable } from "./queryable";
import type { Deck, DeckCategory, Card, CardDirection, CardContent, ItemType, Rating } from "../shared/types";
import { hasCloze } from "../grammar/pattern";
import { getGrammarDetail, listGrammar } from "./grammar.repo";
import { getKanjiExample } from "./kanji.repo";
import { getSetting } from "./user.repo";
import { schedule } from "../srs/scheduler";

const PRESET_DECKS: Omit<Deck, "id">[] = [
  { name: "N5 Từ vựng", category: "vocab", kind: "jlpt_vocab", level: "N5" },
  { name: "N4 Từ vựng", category: "vocab", kind: "jlpt_vocab", level: "N4" },
  { name: "N3 Từ vựng", category: "vocab", kind: "jlpt_vocab", level: "N3" },
  { name: "N2 Từ vựng", category: "vocab", kind: "jlpt_vocab", level: "N2" },
  { name: "N1 Từ vựng", category: "vocab", kind: "jlpt_vocab", level: "N1" },
  { name: "Từ vựng đã lưu", category: "vocab", kind: "bookmarks_vocab", level: null },
  { name: "N5 Kanji", category: "kanji", kind: "jlpt_kanji", level: "N5" },
  { name: "N4 Kanji", category: "kanji", kind: "jlpt_kanji", level: "N4" },
  { name: "N3 Kanji", category: "kanji", kind: "jlpt_kanji", level: "N3" },
  { name: "N2 Kanji", category: "kanji", kind: "jlpt_kanji", level: "N2" },
  { name: "N1 Kanji", category: "kanji", kind: "jlpt_kanji", level: "N1" },
  { name: "Kanji đã lưu", category: "kanji", kind: "bookmarks_kanji", level: null },
  { name: "N5 Ngữ pháp", category: "grammar", kind: "jlpt_grammar", level: "N5" },
  { name: "N4 Ngữ pháp", category: "grammar", kind: "jlpt_grammar", level: "N4" },
  { name: "N3 Ngữ pháp", category: "grammar", kind: "jlpt_grammar", level: "N3" },
  { name: "N2 Ngữ pháp", category: "grammar", kind: "jlpt_grammar", level: "N2" },
  { name: "N1 Ngữ pháp", category: "grammar", kind: "jlpt_grammar", level: "N1" },
];

/** Tạo deck preset còn thiếu (theo kind + level), nên người dùng cũ cũng nhận deck mới. Idempotent. */
export async function ensurePresetDecks(db: Queryable): Promise<void> {
  const have = await db.select<{ kind: string; level: string | null }>(
    "SELECT kind, level FROM decks",
  );
  for (const d of PRESET_DECKS) {
    if (have.some((h) => h.kind === d.kind && h.level === d.level)) continue;
    await db.execute(
      "INSERT INTO decks (name, category, kind, level) VALUES (?,?,?,?)",
      [d.name, d.category, d.kind, d.level],
    );
  }
  // Bản cũ ghi sẵn thẻ ngay khi mở lượt học: mục chưa chấm lần nào thì trả về "mới".
  await db.execute(
    `DELETE FROM cards WHERE item_type <> 'grammar' AND repetitions = 0 AND lapses = 0
     AND (deck_id, item_type, item_id) NOT IN (
       SELECT c.deck_id, c.item_type, c.item_id FROM reviews r JOIN cards c ON c.id = r.card_id)`,
  );
}

export async function listDecks(
  db: Queryable,
  category: DeckCategory,
): Promise<Deck[]> {
  return db.select<Deck>(
    // N5 → N1 rồi deck đã lưu (level NULL); deck thêm sau vẫn đứng đúng chỗ.
    "SELECT id, name, category, kind, level FROM decks WHERE category = ? ORDER BY level IS NULL, level DESC, id",
    [category],
  );
}

const DIRECTIONS: CardDirection[] = ["recognition", "production"];

async function getDeck(db: Queryable, deckId: number): Promise<Deck | undefined> {
  const r = await db.select<Deck>(
    "SELECT id, name, category, kind, level FROM decks WHERE id = ?",
    [deckId],
  );
  return r[0];
}

const ITEM_TYPE: Record<DeckCategory, ItemType> = { vocab: "word", kanji: "kanji", grammar: "grammar" };

/** item_id của vùng chứa deck (từ seed hoặc bookmarks). */
async function poolItemIds(db: Queryable, deck: Deck): Promise<number[]> {
  let rows: { id: number }[];
  switch (deck.kind) {
    case "jlpt_vocab":
      rows = await db.select<{ id: number }>(
        "SELECT id FROM words WHERE jlpt_level = ? ORDER BY is_common DESC, freq_rank IS NULL, freq_rank ASC, id",
        [deck.level],
      );
      break;
    case "jlpt_kanji":
      rows = await db.select<{ id: number }>(
        "SELECT id FROM kanji WHERE jlpt_level = ? ORDER BY stroke_count, id",
        [deck.level],
      );
      break;
    case "bookmarks_vocab":
      rows = await db.select<{ id: number }>(
        "SELECT item_id AS id FROM bookmarks WHERE item_type = 'word' ORDER BY id",
      );
      break;
    case "bookmarks_kanji":
      rows = await db.select<{ id: number }>(
        "SELECT item_id AS id FROM bookmarks WHERE item_type = 'kanji' ORDER BY id",
      );
      break;
    default: // ngữ pháp: người học tự đưa mẫu vào ôn (startGrammar), không có mục mới tự động
      rows = [];
  }
  return rows.map((r) => r.id);
}

async function cardedItemIds(db: Queryable, deckId: number): Promise<Set<number>> {
  const rows = await db.select<{ item_id: number }>(
    "SELECT DISTINCT item_id FROM cards WHERE deck_id = ?",
    [deckId],
  );
  return new Set(rows.map((r) => r.item_id));
}

/** Hai thẻ (hoặc một, theo cài đặt chiều thẻ từ vựng) cho mỗi mục trong tối đa `n` mục mới. Chưa ghi vào DB (id = 0): chấm lần đầu mới tính là đã học. */
export async function getNewCards(
  db: Queryable,
  deckId: number,
  n: number,
): Promise<Card[]> {
  if (n <= 0) return [];
  const deck = await getDeck(db, deckId);
  if (!deck) return [];
  const pool = await poolItemIds(db, deck);
  const carded = await cardedItemIds(db, deckId);
  const only = deck.category === "vocab" ? await getSetting(db, "srsWordDirection") : null;
  const directions = DIRECTIONS.filter((d) => !only || only === "both" || only === d);
  const due = new Date().toISOString();
  return pool.filter((id) => !carded.has(id)).slice(0, n).flatMap((item_id) =>
    directions.map((direction) => ({
      id: 0,
      deck_id: deckId,
      item_type: ITEM_TYPE[deck.category],
      item_id,
      direction,
      ease_factor: 2.5,
      interval_days: 0,
      repetitions: 0,
      lapses: 0,
      due,
    })),
  );
}

/** Các cấp đang học (đã có thẻ ở bộ JLPT), cấp vừa học mục mới gần nhất đứng đầu. */
export async function listActiveLevels(db: Queryable): Promise<string[]> {
  const rows = await db.select<{ level: string }>(
    "SELECT d.level FROM cards c JOIN decks d ON d.id = c.deck_id WHERE d.level IS NOT NULL GROUP BY d.level ORDER BY MAX(c.id) DESC",
  );
  return rows.map((r) => r.level);
}

export interface Upcoming {
  id: number;
  label: string;
  /** số thứ tự bài ngữ pháp trong cấp */
  lesson?: number;
}

/** `n` mục sắp học của một bộ thẻ JLPT, đúng thứ tự sẽ học. Rỗng nghĩa là đã học hết. */
export async function listUpcoming(db: Queryable, deck: Deck, n: number): Promise<Upcoming[]> {
  if (deck.category === "grammar") {
    const learned = await cardedItemIds(db, deck.id);
    const lessons = await listGrammar(db, deck.level!);
    return lessons.map((g, i) => ({ id: g.id, label: g.title, lesson: i + 1 })).filter((g) => !learned.has(g.id)).slice(0, n);
  }
  const ids = [...new Set((await getNewCards(db, deck.id, n)).map((c) => c.item_id))];
  const [column, table] = deck.category === "vocab" ? ["headword", "words"] : ["literal", "kanji"];
  const rows = await db.select<Upcoming>(
    `SELECT id, ${column} AS label FROM ${table} WHERE id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  return ids.map((id) => rows.find((r) => r.id === id)!);
}

/** Ghi mục mới vào DB, trả id của thẻ. Ghi cả hai chiều: thoát giữa chừng thì chiều kia nằm trong phần cần ôn. */
export async function saveNewCard(db: Queryable, card: Card): Promise<number> {
  for (const direction of DIRECTIONS) {
    await db.execute(
      `INSERT OR IGNORE INTO cards (deck_id, item_type, item_id, direction, due)
       VALUES (?,?,?,?,?)`,
      [card.deck_id, card.item_type, card.item_id, direction, card.due],
    );
  }
  const [row] = await db.select<{ id: number }>(
    "SELECT id FROM cards WHERE deck_id = ? AND item_type = ? AND item_id = ? AND direction = ?",
    [card.deck_id, card.item_type, card.item_id, card.direction],
  );
  return row.id;
}

/** Bỏ thẻ từ vựng của chiều đã tắt trong cài đặt (srsWordDirection); bật lại thì học tiếp. */
export const DIRECTION_ON = `NOT EXISTS (SELECT 1 FROM settings
  WHERE key = 'srsWordDirection' AND value <> 'both' AND value <> cards.direction AND cards.item_type = 'word')`;
/** Thẻ còn trong vùng chứa của deck. Deck "đã lưu" bỏ qua mục đã bỏ lưu, lưu lại thì học tiếp; deck JLPT bỏ qua từ mà từ điển mới đã rút khỏi cấp đó. */
export const ACTIVE = `(
  deck_id NOT IN (SELECT id FROM decks WHERE kind IN ('bookmarks_vocab', 'bookmarks_kanji'))
  OR EXISTS (SELECT 1 FROM bookmarks b WHERE b.item_type = cards.item_type AND b.item_id = cards.item_id))
  AND NOT EXISTS (SELECT 1 FROM decks d JOIN words w ON w.id = cards.item_id
    WHERE d.id = cards.deck_id AND d.kind = 'jlpt_vocab' AND w.jlpt_level IS NOT d.level)
  AND ${DIRECTION_ON}`;
/** Phạm vi ôn: một deck (id), một loại gộp mọi deck, hoặc tất cả (null). */
export type ReviewScope = number | ItemType | null;
const TODAY = "date('now', 'localtime')";
/** Đến hạn, tính theo ngày như getForecast: thẻ của hôm nay ôn được từ đầu ngày. */
const IS_DUE = `date(due, 'localtime') <= ${TODAY}`;
const REVIEWED_TODAY = `id IN (SELECT card_id FROM reviews WHERE date(reviewed_at, 'localtime') = ${TODAY})`;
/**
 * Thẻ đến hạn còn trong giới hạn ôn mỗi ngày (cài đặt srsReviewLimit, không đặt thì không giới hạn): thẻ quá hạn lâu nhất trước, phần dư để hôm sau.
 * Như Anki: mỗi thẻ cũ đã ôn hôm nay dùng một suất, dù nhớ hay quên; thẻ quên hôm nay (cả thẻ mới học) luôn hiện lại, ngoài giới hạn.
 */
export const DUE = `(${IS_DUE} AND ${ACTIVE} AND (${REVIEWED_TODAY} OR id IN (
  SELECT id FROM cards WHERE ${IS_DUE} AND ${ACTIVE} AND NOT ${REVIEWED_TODAY} ORDER BY due, id LIMIT COALESCE(
    (SELECT MAX(0, CAST(value AS INTEGER) - (SELECT COUNT(*) FROM cards WHERE date(created_at, 'localtime') < ${TODAY} AND ${REVIEWED_TODAY}))
     FROM settings WHERE key = 'srsReviewLimit'), -1))))`;
/** Thẻ đến hạn trong một ReviewScope (tham số). */
const DUE_WHERE = `COALESCE(?, deck_id) IN (deck_id, item_type) AND ${DUE}`;

/** Số thẻ đến hạn + số mục mới còn được giới thiệu hôm nay (theo newPerDay). Phạm vi nhiều deck thì không có mục mới. */
export async function getDeckCounts(
  db: Queryable,
  deckId: ReviewScope,
  newPerDay: number,
): Promise<{ due: number; newRemaining: number }> {
  const dueRow = await db.select<{ n: number }>(
    `SELECT COUNT(*) AS n FROM cards WHERE ${DUE_WHERE}`,
    [deckId],
  );
  const deck = typeof deckId === "number" ? await getDeck(db, deckId) : undefined;
  if (!deck || typeof deckId !== "number") return { due: dueRow[0]?.n ?? 0, newRemaining: 0 };

  const pool = await poolItemIds(db, deck);
  const carded = await cardedItemIds(db, deckId);
  const poolRemaining = pool.filter((id) => !carded.has(id)).length;

  const introRow = await db.select<{ n: number }>(
    `SELECT COUNT(DISTINCT item_id) AS n FROM cards
     WHERE deck_id = ? AND date(created_at, 'localtime') = date('now', 'localtime')`,
    [deckId],
  );
  const introducedToday = introRow[0]?.n ?? 0;
  const newRemaining = Math.max(
    0,
    Math.min(poolRemaining, newPerDay - introducedToday),
  );
  return { due: dueRow[0]?.n ?? 0, newRemaining };
}

export async function getDueCards(
  db: Queryable,
  deckId: ReviewScope,
  limit: number,
): Promise<Card[]> {
  return db.select<Card>(
    `SELECT id, deck_id, item_type, item_id, direction,
            ease_factor, interval_days, repetitions, lapses, due
     FROM cards WHERE ${DUE_WHERE} ORDER BY due LIMIT ?`,
    [deckId, limit],
  );
}

export async function getCardContent(
  db: Queryable,
  card: Card,
): Promise<CardContent> {
  const base: CardContent = {
    cardId: card.id,
    itemType: card.item_type,
    direction: card.direction,
    japanese: "",
    reading: null,
    meaning: null,
    exampleJp: null,
    exampleFurigana: null,
    exampleEn: null,
    exampleVi: null,
    strokeCount: null,
    level: null,
  };

  if (card.item_type === "word") {
    const w = (
      await db.select<{ headword: string; reading_kana: string; jlpt_level: string | null }>(
        "SELECT headword, reading_kana, jlpt_level FROM words WHERE id = ?",
        [card.item_id],
      )
    )[0];
    const s = (
      await db.select<{ m: string | null }>(
        `SELECT COALESCE(gloss_vi, gloss_en) AS m FROM senses
         WHERE word_id = ? ORDER BY order_idx LIMIT 1`,
        [card.item_id],
      )
    )[0];
    const ex = (
      await db.select<{ jp_text: string; furigana: string | null; translation_en: string | null; translation_vi: string | null }>(
        `SELECT s.jp_text, s.furigana, s.translation_en, s.translation_vi
         FROM sentences s JOIN sentence_words sw ON sw.sentence_id = s.id
         WHERE sw.word_id = ? ORDER BY s.translation_vi IS NULL, s.id LIMIT 1`,
        [card.item_id],
      )
    )[0];
    return {
      ...base,
      japanese: w?.headword ?? "",
      reading: w?.reading_kana ?? null,
      level: w?.jlpt_level ?? null,
      meaning: s?.m ?? null,
      exampleJp: ex?.jp_text ?? null,
      exampleFurigana: ex?.furigana ?? null,
      exampleEn: ex?.translation_en ?? null,
      exampleVi: ex?.translation_vi ?? null,
    };
  }

  if (card.item_type === "grammar") {
    const g = await getGrammarDetail(db, card.item_id);
    const all = g?.examples ?? [];
    const cloze = all.filter((e) => hasCloze(e.furigana ?? e.jp, g!.title));
    const pool = cloze.length ? cloze : all; // không che được câu nào thì thẻ hỏi bằng nghĩa
    const ex = pool[Math.floor(Math.random() * pool.length)];
    return {
      ...base,
      japanese: g?.title ?? "",
      meaning: g?.meaning_vi ?? null,
      level: g?.jlpt_level ?? null,
      exampleJp: ex?.jp ?? null,
      exampleFurigana: ex?.furigana ?? null,
      exampleVi: ex?.vi ?? null,
    };
  }

  // kanji
  const k = (
    await db.select<{
      literal: string;
      on_readings: string | null;
      kun_readings: string | null;
      meaning_vi: string | null;
      meaning_en: string | null;
      han_viet: string | null;
      stroke_count: number | null;
      jlpt_level: string | null;
    }>(
      `SELECT literal, on_readings, kun_readings, meaning_vi, meaning_en, han_viet, stroke_count, jlpt_level
       FROM kanji WHERE id = ?`,
      [card.item_id],
    )
  )[0];
  const ex = await getKanjiExample(db, card.item_id);
  const reading = [k?.on_readings, k?.kun_readings].filter(Boolean).join(" / ") || null;
  return {
    ...base,
    japanese: k?.literal ?? "",
    reading,
    // "HỌC — học, nghiên cứu": âm Hán-Việt giúp người Việt nhớ kanji
    meaning:
      [k?.han_viet?.toLocaleUpperCase("vi"), k?.meaning_vi ?? k?.meaning_en].filter(Boolean).join(" — ") || null,
    exampleJp: ex?.jp_text ?? null,
    exampleFurigana: ex?.furigana ?? null,
    exampleEn: ex?.translation_en ?? null,
    exampleVi: ex?.translation_vi ?? null,
    strokeCount: k?.stroke_count ?? null,
    level: k?.jlpt_level ?? null,
  };
}

/** Ghi lượt ôn, trả thẻ với lịch mới (dùng thẻ này nếu còn ôn tiếp trong phiên). */
export async function recordReview(
  db: Queryable,
  card: Card,
  rating: Rating,
): Promise<Card> {
  const res = schedule(
    {
      easeFactor: card.ease_factor,
      intervalDays: card.interval_days,
      repetitions: card.repetitions,
      lapses: card.lapses,
    },
    rating,
    new Date(),
  );
  const id = card.id || (await saveNewCard(db, card));
  await db.execute(
    `UPDATE cards SET ease_factor = ?, interval_days = ?, repetitions = ?, lapses = ?, due = ?
     WHERE id = ?`,
    [
      res.state.easeFactor,
      res.state.intervalDays,
      res.state.repetitions,
      res.state.lapses,
      res.due.toISOString(),
      id,
    ],
  );
  await db.execute(
    "INSERT INTO reviews (card_id, rating, interval_after) VALUES (?,?,?)",
    [id, rating, res.state.intervalDays],
  );
  return {
    ...card,
    id,
    ease_factor: res.state.easeFactor,
    interval_days: res.state.intervalDays,
    repetitions: res.state.repetitions,
    lapses: res.state.lapses,
    due: res.due.toISOString(),
  };
}

export interface GrammarCard {
  deck_id: number;
  item_id: number;
}

/** Các mẫu ngữ pháp đã học: có thẻ nghĩa là đã học. */
export const listGrammarCards = (db: Queryable): Promise<GrammarCard[]> =>
  db.select<GrammarCard>("SELECT deck_id, item_id FROM cards WHERE item_type = 'grammar'");

/** Đánh dấu đã học một mẫu ngữ pháp: tạo thẻ, đến hạn ngay. */
export async function startGrammar(db: Queryable, grammarId: number): Promise<void> {
  await db.execute(
    `INSERT OR IGNORE INTO cards (deck_id, item_type, item_id, direction, due)
     SELECT d.id, 'grammar', g.id, 'production', ?
     FROM grammar g JOIN decks d ON d.kind = 'jlpt_grammar' AND d.level = g.jlpt_level WHERE g.id = ?`,
    [new Date().toISOString(), grammarId],
  );
}

/** Bỏ đánh dấu: xoá thẻ, giữ lượt ôn để chuỗi ngày và số thẻ đã học không đổi. */
export async function removeGrammar(db: Queryable, grammarId: number): Promise<void> {
  await db.execute("DELETE FROM cards WHERE item_type = 'grammar' AND item_id = ?", [grammarId]);
}
