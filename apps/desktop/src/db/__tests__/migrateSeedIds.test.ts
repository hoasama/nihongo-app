// @vitest-environment node
import { describe, it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const { migrateSeedIds } = createRequire(import.meta.url)("../../../electron/migrateSeedIds.cjs");
const userSchema = readFileSync(new URL("../../../../../packages/core/src/db/user-schema.sql", import.meta.url), "utf8");

function makeDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(userSchema);
  for (const s of ["seed", "oldseed"]) {
    db.exec(`ATTACH DATABASE ':memory:' AS ${s}`);
    db.exec(`CREATE TABLE ${s}.words (id INTEGER PRIMARY KEY, headword TEXT, reading_kana TEXT)`);
    db.exec(`CREATE TABLE ${s}.kanji (id INTEGER PRIMARY KEY, literal TEXT)`);
  }
  // Seed cũ: id theo thứ tự chèn. Seed mới: words.id = ent_seq, kanji.id = mã Unicode.
  db.exec(`INSERT INTO oldseed.words VALUES (1,'食べる','たべる'),(2,'消えた語','きえたご'),(3,'ある','ある'),(4,'ある','ある'),(5,'と','と'),(6,'と','と')`);
  db.exec(`INSERT INTO oldseed.kanji VALUES (1,'日'),(2,'本')`);
  db.exec(`INSERT INTO seed.words VALUES (1358280,'食べる','たべる'),(1296400,'ある','ある'),(1008490,'と','と'),(2028990,'と','と')`);
  db.exec(`INSERT INTO seed.kanji VALUES (26085,'日'),(26412,'本')`);
  return db;
}

const ids = (db: DatabaseSync, sql: string) => db.prepare(sql).all().map((r) => Object.values(r as object));

describe("migrateSeedIds", () => {
  it("đổi item_id sang id ổn định, xoá mục không còn, giữ nguyên ngữ pháp", () => {
    const db = makeDb();
    db.exec(`INSERT INTO bookmarks (item_type, item_id) VALUES ('word',1),('kanji',1),('grammar',7),('word',3),('word',4),('word',6),('word',5)`);
    db.exec(`INSERT INTO notes (item_type, item_id, body) VALUES ('kanji',2,'ghi chú')`);
    db.exec(`INSERT INTO decks (id, name, category, kind) VALUES (1,'d','vocab','jlpt_vocab')`);
    db.exec(`INSERT INTO cards (id, deck_id, item_type, item_id, direction, due) VALUES (1,1,'word',1,'recognition','x'),(2,1,'word',2,'recognition','x')`);
    db.exec(`INSERT INTO reviews (card_id, rating, interval_after) VALUES (1,'good',1),(2,'good',1)`);

    expect(migrateSeedIds(db)).toEqual({ moved: 7, dropped: 2 });
    // 'ある' id 3 và 4 cùng về 1296400 (seed mới chỉ còn 1 mục) → giữ một dòng.
    // 'と' có 2 mục ở cả hai seed → mục thứ k cũ về mục thứ k mới.
    expect(ids(db, "SELECT item_type, item_id FROM bookmarks ORDER BY id")).toEqual([
      ["word", 1358280],
      ["kanji", 26085],
      ["grammar", 7],
      ["word", 1296400],
      ["word", 2028990],
      ["word", 1008490],
    ]);
    expect(ids(db, "SELECT item_id FROM notes")).toEqual([[26412]]);
    expect(ids(db, "SELECT id, item_id FROM cards")).toEqual([[1, 1358280]]);
    expect(ids(db, "SELECT card_id FROM reviews")).toEqual([[1], [2]]); // thẻ mất, lịch sử ôn còn
  });

  it("seed cũ đã dùng id ổn định → không làm gì", () => {
    const db = makeDb();
    db.exec(`DELETE FROM oldseed.kanji; INSERT INTO oldseed.kanji VALUES (26085,'日')`);
    db.exec(`INSERT INTO bookmarks (item_type, item_id) VALUES ('word',1)`);
    expect(migrateSeedIds(db)).toBeNull();
    expect(ids(db, "SELECT item_id FROM bookmarks")).toEqual([[1]]);
  });
});
