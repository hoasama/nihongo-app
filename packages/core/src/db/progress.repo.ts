import type { Queryable } from "./queryable";
import type { ItemType } from "../shared/types";
import { ACTIVE, DIRECTION_ON, DUE } from "./srs.repo";

/** Khoảng ôn từ mức này (ngày) thì coi là đã thuộc. */
export const KNOWN_DAYS = 21;

export interface Activity {
  /** số ngày học liên tiếp; hôm nay chưa ôn thì tính tới hôm qua */
  streak: number;
  /** chuỗi dài nhất từ trước tới nay */
  best: number;
  /** 7 ngày qua, hôm nay ở cuối: ngày đó có học không */
  week: boolean[];
  reviewedToday: number;
  /** thẻ đã chấm (cả thẻ mới lẫn thẻ ôn) và mục mới đưa vào ôn trong 7 ngày, tính cả hôm nay */
  reviewedWeek: number;
  newWeek: number;
}

export async function getActivity(db: Queryable): Promise<Activity> {
  // Trong một chuỗi liên tiếp xếp ngược, ngày + số thứ tự không đổi.
  const [row] = await db.select<Omit<Activity, "week">>(
    `WITH days AS (SELECT DISTINCT julianday(date(reviewed_at, 'localtime')) AS day FROM reviews),
          runs AS (SELECT day + row_number() OVER (ORDER BY day DESC) AS run FROM days)
     SELECT
       (SELECT COUNT(DISTINCT card_id) FROM reviews
         WHERE date(reviewed_at, 'localtime') = date('now', 'localtime')) AS reviewedToday,
       (SELECT COUNT(DISTINCT card_id) FROM reviews
         WHERE date(reviewed_at, 'localtime') >= date('now', 'localtime', '-6 days')) AS reviewedWeek,
       (SELECT COUNT(*) FROM (SELECT 1 FROM cards GROUP BY item_type, item_id
         HAVING date(MIN(created_at), 'localtime') >= date('now', 'localtime', '-6 days'))) AS newWeek,
       (SELECT COALESCE(MAX(n), 0) FROM (SELECT COUNT(*) AS n FROM runs GROUP BY run)) AS best,
       (SELECT COUNT(*) FROM runs WHERE run = (SELECT MAX(day) + 1 FROM days)
         AND (SELECT MAX(day) FROM days) >= julianday(date('now', 'localtime')) - 1) AS streak`,
  );
  const studied = await db.select<{ ago: number }>(
    `SELECT DISTINCT CAST(julianday(date('now', 'localtime')) - julianday(date(reviewed_at, 'localtime')) AS INTEGER) AS ago
     FROM reviews WHERE date(reviewed_at, 'localtime') >= date('now', 'localtime', '-6 days')`,
  );
  return { ...row, week: Array.from({ length: 7 }, (_, i) => studied.some((s) => s.ago === 6 - i)) };
}

export interface LevelProgress {
  type: ItemType;
  total: number;
  /** đã có thẻ, kể cả đã thuộc */
  started: number;
  known: number;
}

const TABLES: [ItemType, string][] = [["word", "words"], ["kanji", "kanji"], ["grammar", "grammar"]];

/** Từ vựng, kanji, ngữ pháp của một cấp: tổng, đã học, đã thuộc. Đếm theo mục, không theo thẻ. */
export function getLevelProgress(db: Queryable, level: string): Promise<LevelProgress[]> {
  return Promise.all(
    TABLES.map(async ([type, table]) => {
      // Một mục có thể nằm ở hai bộ thẻ (cấp và đã lưu): mỗi chiều lấy thẻ nhớ lâu nhất, rồi lấy chiều yếu nhất.
      const [row] = await db.select<Omit<LevelProgress, "type">>(
        `SELECT COUNT(*) AS total, COUNT(c.item_id) AS started, COALESCE(SUM(c.days >= ?), 0) AS known
         FROM ${table} t LEFT JOIN (
           SELECT item_id, MIN(days) AS days FROM (
             SELECT item_id, MAX(interval_days) AS days FROM cards WHERE item_type = ? AND ${DIRECTION_ON} GROUP BY item_id, direction
           ) GROUP BY item_id
         ) c ON c.item_id = t.id
         WHERE t.jlpt_level = ?`,
        [KNOWN_DAYS, type, level],
      );
      return { type, ...row };
    }),
  );
}

/** Học lại từ đầu các mảng của một cấp: xoá thẻ (cả ở bộ đã lưu). Lượt ôn (chuỗi ngày), mục đã lưu và ghi chú giữ nguyên. */
export async function resetProgress(db: Queryable, level: string, types: ItemType[]): Promise<void> {
  for (const [type, table] of TABLES) {
    if (!types.includes(type)) continue;
    await db.execute(`DELETE FROM cards WHERE item_type = ? AND item_id IN (SELECT id FROM ${table} WHERE jlpt_level = ?)`, [type, level]);
  }
}

/** Số thẻ đến hạn của 7 ngày, bắt đầu từ hôm nay (gồm cả thẻ quá hạn). Phần vượt giới hạn ôn hôm nay tính vào ngày mai. */
export async function getForecast(db: Queryable): Promise<number[]> {
  const rows = await db.select<{ day: number; n: number }>(
    `SELECT MAX(0, CAST(julianday(date(due, 'localtime')) - julianday(date('now', 'localtime')) AS INTEGER)) AS day,
            COUNT(*) AS n
     FROM cards WHERE ${ACTIVE} GROUP BY 1`,
  );
  const days = Array.from({ length: 7 }, (_, i) => rows.find((r) => r.day === i)?.n ?? 0);
  const [{ n: today }] = await db.select<{ n: number }>(`SELECT COUNT(*) AS n FROM cards WHERE ${DUE}`);
  days[1] += days[0] - today;
  days[0] = today;
  return days;
}

export interface TodayByType {
  type: ItemType;
  due: number;
  /** hôm nay đã chấm ít nhất một thẻ loại này */
  reviewed: number;
}

/** Thẻ đến hạn hôm nay theo loại; loại chưa học thì không có dòng. */
export const getTodayByType = (db: Queryable): Promise<TodayByType[]> =>
  db.select<TodayByType>(
    `SELECT item_type AS type, SUM(${DUE}) AS due,
       MAX(id IN (SELECT card_id FROM reviews WHERE date(reviewed_at, 'localtime') = date('now', 'localtime'))) AS reviewed
     FROM cards WHERE ${ACTIVE} GROUP BY item_type`,
  );

export interface WeakItem {
  item_type: ItemType;
  item_id: number;
  lapses: number;
  label: string;
  meaning: string | null;
}

/** 5 mục hay quên nhất (quên từ 2 lần), trừ mục đã thuộc. */
export const listWeakItems = (db: Queryable): Promise<WeakItem[]> =>
  db.select<WeakItem>(
    `SELECT * FROM (
       SELECT item_type, item_id, SUM(lapses) AS lapses,
         CASE item_type WHEN 'word' THEN (SELECT headword FROM words WHERE id = item_id)
           WHEN 'kanji' THEN (SELECT literal FROM kanji WHERE id = item_id)
           ELSE (SELECT title FROM grammar WHERE id = item_id) END AS label,
         CASE item_type WHEN 'word' THEN (SELECT COALESCE(gloss_vi, gloss_en) FROM senses WHERE word_id = item_id ORDER BY order_idx LIMIT 1)
           WHEN 'kanji' THEN (SELECT COALESCE(meaning_vi, meaning_en) FROM kanji WHERE id = item_id)
           ELSE (SELECT meaning_vi FROM grammar WHERE id = item_id) END AS meaning
       FROM cards WHERE ${DIRECTION_ON} GROUP BY item_type, item_id HAVING SUM(lapses) >= 2 AND MIN(interval_days) < ${KNOWN_DAYS}
     ) WHERE label IS NOT NULL ORDER BY lapses DESC, item_id LIMIT 5`,
  );
