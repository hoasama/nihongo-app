import type { Queryable } from "./queryable";
import type { Bookmark, ItemType } from "../shared/types";

export async function isBookmarked(
  db: Queryable,
  type: ItemType,
  itemId: number,
): Promise<boolean> {
  const r = await db.select<{ n: number }>(
    "SELECT COUNT(*) AS n FROM bookmarks WHERE item_type = ? AND item_id = ?",
    [type, itemId],
  );
  return (r[0]?.n ?? 0) > 0;
}

export async function addBookmark(
  db: Queryable,
  type: ItemType,
  itemId: number,
): Promise<void> {
  await db.execute(
    "INSERT OR IGNORE INTO bookmarks (item_type, item_id) VALUES (?, ?)",
    [type, itemId],
  );
}

export async function removeBookmark(
  db: Queryable,
  type: ItemType,
  itemId: number,
): Promise<void> {
  await db.execute(
    "DELETE FROM bookmarks WHERE item_type = ? AND item_id = ?",
    [type, itemId],
  );
}

/** Khôi phục bookmark đã xoá, giữ nguyên id và created_at (để không đổi thứ tự trong danh sách). */
export async function restoreBookmark(
  db: Queryable,
  b: { id: number; item_type: ItemType; item_id: number; created_at: string },
): Promise<void> {
  await db.execute(
    "INSERT OR IGNORE INTO bookmarks (id, item_type, item_id, created_at) VALUES (?, ?, ?, ?)",
    [b.id, b.item_type, b.item_id, b.created_at],
  );
}

export async function listBookmarks(db: Queryable): Promise<Bookmark[]> {
  return db.select<Bookmark>(
    "SELECT id, item_type, item_id, created_at FROM bookmarks ORDER BY created_at DESC, id DESC",
  );
}

export interface BookmarkDetailed {
  id: number;
  item_type: ItemType;
  item_id: number;
  label: string | null;
  /** kana của từ / âm kun-on đầu của kanji / cấu trúc ngữ pháp */
  reading: string | null;
  romaji: string | null;
  /** âm Hán-Việt (từ: ghép âm đầu của từng chữ Hán) */
  han_viet: string | null;
  meaning: string | null;
  created_at: string;
}

// âm Hán-Việt đầu tiên trong chuỗi "Hạ, Giá"
const FIRST_HV = (col: string) =>
  `CASE WHEN instr(${col}, ',') > 0 THEN substr(${col}, 1, instr(${col}, ',') - 1) ELSE ${col} END`;

/** Bookmark kèm nhãn hiển thị (headword/literal/title), cách đọc, Hán-Việt, nghĩa — join sang seed. */
export async function listBookmarksDetailed(
  db: Queryable,
): Promise<BookmarkDetailed[]> {
  const rows = await db.select<BookmarkDetailed>(
    `SELECT b.id AS id, b.item_type, b.item_id, w.headword AS label,
       w.reading_kana AS reading, w.reading_romaji AS romaji, NULL AS han_viet,
       COALESCE(
         (SELECT gloss_vi FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1),
         (SELECT gloss_en FROM senses WHERE word_id = w.id ORDER BY order_idx LIMIT 1)) AS meaning,
       b.created_at
     FROM bookmarks b LEFT JOIN words w ON w.id = b.item_id WHERE b.item_type = 'word'
     UNION ALL
     SELECT b.id, b.item_type, b.item_id, k.literal, COALESCE(k.kun_readings, k.on_readings), NULL,
       ${FIRST_HV("k.han_viet")}, COALESCE(k.meaning_vi, k.meaning_en), b.created_at
     FROM bookmarks b LEFT JOIN kanji k ON k.id = b.item_id WHERE b.item_type = 'kanji'
     UNION ALL
     SELECT b.id, b.item_type, b.item_id, g.title, g.structure, NULL, NULL, g.meaning_vi, b.created_at
     FROM bookmarks b LEFT JOIN grammar g ON g.id = b.item_id WHERE b.item_type = 'grammar'
     ORDER BY created_at DESC, id DESC`,
  );
  // Hán-Việt của từ = âm đầu của từng chữ Hán theo thứ tự trong headword.
  const words = rows.filter((r) => r.item_type === "word" && r.label);
  const chars = [...new Set(words.flatMap((r) => [...r.label!]))];
  if (chars.length === 0) return rows;
  const hv = new Map(
    (
      await db.select<{ literal: string; hv: string }>(
        `SELECT literal, ${FIRST_HV("han_viet")} AS hv FROM kanji
         WHERE han_viet IS NOT NULL AND literal IN (${chars.map(() => "?").join(",")})`,
        chars,
      )
    ).map((k) => [k.literal, k.hv]),
  );
  for (const r of words)
    r.han_viet = [...r.label!].flatMap((c) => hv.get(c) ?? []).join(" ") || null;
  return rows;
}

export async function getNote(
  db: Queryable,
  type: ItemType,
  itemId: number,
): Promise<string | null> {
  const r = await db.select<{ body: string }>(
    "SELECT body FROM notes WHERE item_type = ? AND item_id = ?",
    [type, itemId],
  );
  return r[0]?.body ?? null;
}

export async function saveNote(
  db: Queryable,
  type: ItemType,
  itemId: number,
  body: string,
): Promise<void> {
  if (!body.trim()) {
    await db.execute(
      "DELETE FROM notes WHERE item_type = ? AND item_id = ?",
      [type, itemId],
    );
    return;
  }
  await db.execute(
    `INSERT INTO notes (item_type, item_id, body, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(item_type, item_id)
     DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
    [type, itemId, body],
  );
}

export async function getSetting(
  db: Queryable,
  key: string,
): Promise<string | null> {
  const r = await db.select<{ value: string }>(
    "SELECT value FROM settings WHERE key = ?",
    [key],
  );
  return r[0]?.value ?? null;
}

export async function setSetting(
  db: Queryable,
  key: string,
  value: string,
): Promise<void> {
  await db.execute(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}
