import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ExecuteResult, Queryable } from "../queryable";

const seedSchema = readFileSync(
  new URL("../../../../../scripts/build-seed/src/schema.sql", import.meta.url),
  "utf8",
);
const userSchema = readFileSync(
  new URL("../user-schema.sql", import.meta.url),
  "utf8",
);

export interface TestDb {
  q: Queryable;
  raw: DatabaseSync;
}

/**
 * DB :memory: gộp cả bảng seed (words/kanji/...) lẫn bảng user
 * (settings/bookmarks/notes) trong một DB — khớp cách SQLite phân giải tên
 * bảng không prefix ở runtime (main + attached seed).
 */
export function makeTestDb(): TestDb {
  const db = new DatabaseSync(":memory:");
  db.exec(seedSchema);
  db.exec(userSchema);

  const q: Queryable = {
    select: async <T>(sql: string, params: unknown[] = []) => {
      // better-sqlite3 (app thật) không nhận ?1, ?2 với mảng tham số, còn node:sqlite thì nhận.
      if (/\?\d/.test(sql)) throw new Error("Dùng ? thay cho ?1, ?2");
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    execute: async (sql: string, params: unknown[] = []): Promise<ExecuteResult> => {
      const r = db.prepare(sql).run(...(params as never[]));
      return {
        lastInsertRowid: Number(r.lastInsertRowid),
        changes: Number(r.changes),
      };
    },
  };
  return { q, raw: db };
}
