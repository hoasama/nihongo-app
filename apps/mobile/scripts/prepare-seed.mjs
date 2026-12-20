// Nén seed.sqlite của app desktop thành public/seed.bin (gzip) + src/seed.json (phiên bản, dung lượng).
// Đuôi .bin để web server không tự gắn Content-Encoding: gzip rồi giải nén giùm.
// Dùng: npm run seed:mobile [-- đường/dẫn/seed.sqlite]
import assert from "node:assert";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";

const src = process.argv[2] ?? "../../resources/seed.sqlite";
const dir = mkdtempSync(join(tmpdir(), "seed-"));
try {
  // Làm trên bản chép để không đụng file của app desktop.
  const copy = join(dir, "copy.sqlite");
  const out = join(dir, "out.sqlite");
  copyFileSync(src, copy);
  if (existsSync(`${src}-wal`)) copyFileSync(`${src}-wal`, `${copy}-wal`);
  let db = new DatabaseSync(copy);
  db.prepare("VACUUM INTO ?").run(out);
  db.close();

  db = new DatabaseSync(out);
  db.exec("PRAGMA journal_mode = DELETE"); // SQLite trên trình duyệt không dùng WAL
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  const hit = db
    .prepare("SELECT w.headword FROM words_fts JOIN words w ON w.id = words_fts.word_id WHERE words_fts MATCH 'taberu*'")
    .all();
  assert(hit.some((w) => w.headword === "食べる"), "seed không tìm được 食べる");
  db.close();

  const raw = readFileSync(out);
  const gz = gzipSync(raw, { level: 9 });
  const version = createHash("sha256").update(raw).digest("hex").slice(0, 12);
  writeFileSync("public/seed.bin", gz);
  writeFileSync("src/seed.json", JSON.stringify({ version, bytes: gz.length }) + "\n");
  console.log(`seed ${version}: ${(raw.length / 1e6).toFixed(1)} MB → ${(gz.length / 1e6).toFixed(1)} MB`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
