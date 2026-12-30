import type { Queryable } from "./queryable";

// Tên cột lấy từ đây, không bao giờ lấy từ file sao lưu.
const TABLES = {
  settings: ["key", "value"],
  bookmarks: ["id", "item_type", "item_id", "created_at"],
  notes: ["id", "item_type", "item_id", "body", "updated_at"],
  decks: ["id", "name", "category", "kind", "level", "created_at"],
  cards: ["id", "deck_id", "item_type", "item_id", "direction", "ease_factor", "interval_days", "repetitions", "lapses", "due", "created_at"],
  reviews: ["id", "card_id", "rating", "reviewed_at", "interval_after"],
};
/** Phiên bản từ điển đang nằm trên máy: thuộc về máy, không theo file sao lưu. */
const KEEP = "seedVersion";

async function transaction(db: Queryable, run: () => Promise<void>) {
  await db.execute("BEGIN");
  try {
    await run();
    await db.execute("COMMIT");
  } catch (e) {
    await db.execute("ROLLBACK");
    throw e;
  }
}

/** Toàn bộ dữ liệu học (lịch ôn, mục đã lưu, ghi chú, cài đặt) thành JSON. */
export async function exportUserData(db: Queryable): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  for (const [table, cols] of Object.entries(TABLES)) {
    tables[table] = await db.select(`SELECT ${cols.join(", ")} FROM ${table}${table === "settings" ? ` WHERE key <> '${KEEP}'` : ""}`);
  }
  return JSON.stringify({ app: "nihongo", version: 1, tables });
}

/** Đọc file sao lưu; ném lỗi nếu không phải file của app. */
export function parseBackup(text: string): Record<string, unknown[]> {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (data?.app !== "nihongo" || data.version !== 1 || !Object.keys(TABLES).every((t) => Array.isArray(data.tables?.[t])))
    throw new Error("File này không phải bản sao lưu của app.");
  return data.tables;
}

/** Thay toàn bộ dữ liệu học bằng bản sao lưu. Hỏng giữa chừng thì giữ nguyên dữ liệu cũ. */
export const importUserData = (db: Queryable, tables: Record<string, unknown[]>): Promise<void> =>
  transaction(db, async () => {
    for (const [table, cols] of Object.entries(TABLES)) {
      const mine = table === "settings" ? ` WHERE key <> '${KEEP}'` : "";
      await db.execute(`DELETE FROM ${table}${mine}`);
      await db.execute(
        `INSERT INTO ${table} (${cols.join(", ")})
         SELECT * FROM (SELECT ${cols.map((c) => `json_extract(value, '$.${c}') AS ${c}`).join(", ")} FROM json_each(?))${mine}`,
        [JSON.stringify(tables[table])],
      );
    }
  });

/** Xoá lịch ôn, chuỗi ngày học và mục đã lưu. Ghi chú, cài đặt giữ nguyên. */
export const resetAllProgress = (db: Queryable): Promise<void> =>
  transaction(db, async () => {
    for (const table of ["cards", "reviews", "bookmarks"]) await db.execute(`DELETE FROM ${table}`);
  });
