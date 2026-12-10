// Chuyển item_id (bookmarks, notes, cards) từ id seed kiểu cũ (đánh số theo thứ tự chèn)
// sang id ổn định: words.id = ent_seq của JMdict, kanji.id = mã Unicode của chữ.
// db: kết nối user.sqlite đã ATTACH seed mới là `seed` và seed cũ là `oldseed`.
// Chạy được với better-sqlite3 (Electron) lẫn node:sqlite (test).

const TABLES = ["bookmarks", "notes", "cards"];

/** Seed dùng id kiểu cũ khi có kanji mà id ≠ mã Unicode (bảng kanji rỗng → coi như kiểu mới). */
function isLegacySeed(db, schema) {
  return db.prepare(`SELECT 1 AS x FROM ${schema}.kanji WHERE id <> unicode(literal) LIMIT 1`).get() !== undefined;
}

/**
 * Trả về số dòng đã đổi id và số dòng bị xoá (từ không còn trong seed mới), hoặc null nếu không cần chuyển.
 * backupPath: chép user.sqlite ra đây trước khi sửa, để lấy lại được dữ liệu nếu chuyển sai.
 */
function migrateSeedIds(db, backupPath) {
  if (!isLegacySeed(db, "oldseed") || isLegacySeed(db, "seed")) return null;
  if (backupPath) db.prepare("VACUUM main INTO ?").run(backupPath);
  const used = TABLES.map((t) => `SELECT item_type, item_id FROM ${t}`).join(" UNION ");
  db.exec("BEGIN");
  try {
    db.exec(`
      CREATE TEMP TABLE idmap (item_type TEXT, old_id INTEGER, new_id INTEGER, PRIMARY KEY (item_type, old_id));
      -- Từ: khớp theo (headword, reading_kana). Nhiều mục trùng cặp (vd 2 mục アルバイト) thì mục thứ k
      -- cũ ↔ mục thứ k mới (cả hai đều theo thứ tự file JMdict); thiếu mục thứ k thì về mục đầu.
      CREATE TEMP TABLE nw AS SELECT id, headword, reading_kana,
        row_number() OVER (PARTITION BY headword, reading_kana ORDER BY id) AS rk FROM seed.words;
      CREATE INDEX temp.nw_key ON nw (headword, reading_kana, rk);
      CREATE TEMP TABLE ow (id INTEGER PRIMARY KEY, headword TEXT, reading_kana TEXT, rk INTEGER);
      INSERT INTO ow SELECT id, headword, reading_kana,
        row_number() OVER (PARTITION BY headword, reading_kana ORDER BY id) FROM oldseed.words;
      CREATE TEMP TABLE used (item_type TEXT, item_id INTEGER, PRIMARY KEY (item_type, item_id));
      INSERT OR IGNORE INTO used ${used};
      INSERT INTO idmap
        SELECT 'word', o.id,
               COALESCE((SELECT n.id FROM nw n WHERE n.headword = o.headword AND n.reading_kana = o.reading_kana AND n.rk = o.rk),
                        (SELECT n.id FROM nw n WHERE n.headword = o.headword AND n.reading_kana = o.reading_kana AND n.rk = 1))
          FROM used u JOIN ow o ON o.id = u.item_id WHERE u.item_type = 'word';
      INSERT INTO idmap
        SELECT 'kanji', o.id, n.id FROM used u JOIN oldseed.kanji o ON o.id = u.item_id
          LEFT JOIN seed.kanji n ON n.literal = o.literal WHERE u.item_type = 'kanji';
    `);
    let moved = 0;
    let dropped = 0;
    for (const t of TABLES) {
      // Đổi sang số âm trước để id mới không đụng UNIQUE với id cũ chưa đổi; hai id cũ cùng về
      // một id mới thì dòng sau bị bỏ qua (giữ dòng đầu).
      moved += Number(
        db.prepare(
          `UPDATE OR IGNORE ${t} SET item_id = -(SELECT new_id FROM idmap m WHERE m.item_type = ${t}.item_type AND m.old_id = ${t}.item_id)
            WHERE item_type IN ('word','kanji')
              AND (SELECT new_id FROM idmap m WHERE m.item_type = ${t}.item_type AND m.old_id = ${t}.item_id) IS NOT NULL`,
        ).run().changes,
      );
      // Dòng còn id dương: từ/kanji không còn trong seed mới hoặc bị trùng → xoá thay vì trỏ sai.
      const stale = `SELECT id FROM ${t} WHERE item_type IN ('word','kanji') AND item_id > 0`;
      if (t === "cards") db.exec(`DELETE FROM reviews WHERE card_id IN (${stale})`);
      dropped += Number(db.prepare(`DELETE FROM ${t} WHERE id IN (${stale})`).run().changes);
      db.exec(`UPDATE ${t} SET item_id = -item_id WHERE item_type IN ('word','kanji') AND item_id < 0`);
    }
    db.exec("DROP TABLE temp.idmap; DROP TABLE temp.nw; DROP TABLE temp.ow; DROP TABLE temp.used");
    db.exec("COMMIT");
    return { moved, dropped };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

module.exports = { migrateSeedIds };
