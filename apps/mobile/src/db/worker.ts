// SQLite WASM chạy trong worker, file nằm ở OPFS. user.sqlite (ghi) ATTACH seed (từ điển) như bản desktop.
import sqlite3InitModule, { type Database, type SAHPoolUtil } from "@sqlite.org/sqlite-wasm";
import userDdl from "@nihongo/core/db/user-schema.sql?raw";
import seed from "../seed.json";

export type Request =
  | { id: number; op: "init"; seedUrl: string }
  | { id: number; op: "select" | "execute"; sql: string; params: unknown[] };
export type Response =
  | { progress: number }
  | { id: number; result: unknown }
  | { id: number; error: string };

const post = (m: Response) => self.postMessage(m);
const seedFile = (version: string) => `/seed-${version}.sqlite`;

let db: Database;

function select(sql: string, params: unknown[] = []) {
  return db.exec({ sql, bind: params as never, rowMode: "object", returnValue: "resultRows" });
}

const errText = (e: unknown) => (e instanceof Error || e instanceof DOMException ? `${e.name}: ${e.message}` : String(e));

/** Thử từng bước của OPFS trên một file tạm, trả về bước hỏng đầu tiên (để chẩn đoán trên iPhone). */
async function probeStorage(): Promise<string> {
  const name = `probe-${Date.now()}`;
  let step = "getDirectory";
  try {
    const root = await navigator.storage.getDirectory();
    step = "getFileHandle";
    const file = await root.getFileHandle(name, { create: true });
    try {
      step = "createSyncAccessHandle";
      // kiểu này chỉ có trong lib WebWorker
      const h = await (file as unknown as { createSyncAccessHandle(): Promise<{ write(b: Uint8Array): number; close(): void }> }).createSyncAccessHandle();
      step = "write";
      try {
        h.write(new Uint8Array(4096));
      } finally {
        h.close();
      }
    } finally {
      await root.removeEntry(name).catch(() => {});
    }
    return "Kiểm tra: file mới ghi được → file cũ đang bị giữ, hãy đóng các tab khác của app.";
  } catch (e) {
    return `Kiểm tra: hỏng ở ${step} (${errText(e)}). Nếu đang dùng tab ẩn danh, hãy mở bằng tab Safari thường.`;
  }
}

async function openPool(init: Awaited<ReturnType<typeof sqlite3InitModule>>): Promise<SAHPoolUtil> {
  // Vừa tải lại trang thì worker cũ có thể chưa nhả khoá file → thử lại vài lần.
  for (let i = 0; ; i++) {
    try {
      const opts = {
        preserveOnInitFailure: true, // mặc định là false: mở lỗi sẽ XOÁ cả kho, mất dữ liệu học
        forceReinitIfPreviouslyFailed: true, // thiếu trong khai báo kiểu; không có thì lần sau trả lại lỗi cũ
      };
      return await init.installOpfsSAHPoolVfs(opts as object);
    } catch (e) {
      if (i >= 5) throw new Error(`Không mở được bộ nhớ.\n${errText(e)}\n${await probeStorage()}`, { cause: e });
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

async function downloadSeed(pool: SAHPoolUtil, url: string) {
  // ?v= để không nhận bản cũ từ bộ nhớ đệm rồi lưu nhầm thành phiên bản mới
  const res = await fetch(`${url}?v=${seed.version}`);
  if (!res.ok || !res.body) throw new Error(`Không tải được từ điển (HTTP ${res.status}).`);
  let got = 0;
  const reader = res.body
    .pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, c) {
          got += chunk.length;
          post({ progress: got / seed.bytes });
          c.enqueue(chunk);
        },
      }),
    )
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const file = seedFile(seed.version);
  // Giữ chỗ trước: importDb chỉ đặt tên file khi ghi xong, lưu từ giữa chừng sẽ làm SQLite ghi đè lên file này.
  new pool.OpfsSAHPoolDb(file).close();
  // Ghi từng khúc để không giữ cả 90 MB trong RAM.
  await pool.importDb(file, async () => (await reader.read()).value);
  db.exec({
    sql: "INSERT INTO settings (key, value) VALUES ('seedVersion', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    bind: [seed.version],
  });
}

async function init(seedUrl: string) {
  const sqlite3 = await sqlite3InitModule();
  const pool = await openPool(sqlite3);
  db = new pool.OpfsSAHPoolDb("/user.sqlite");
  db.exec("PRAGMA temp_store = MEMORY");
  db.exec(userDdl);

  // seedVersion chỉ ghi sau khi chép xong, nên file tải dở không bao giờ được dùng.
  let version = select("SELECT value FROM settings WHERE key = 'seedVersion'")[0]?.value as string | undefined;
  if (version && !pool.getFileNames().includes(seedFile(version))) version = undefined;
  // Dọn từ điển cũ và bản tải dở của lần mở trước.
  for (const f of pool.getFileNames()) if (f.startsWith("/seed-") && f !== (version && seedFile(version))) pool.unlink(f);

  if (!version) {
    await downloadSeed(pool, seedUrl);
    version = seed.version;
  } else if (version !== seed.version) {
    // Mở ngay bằng bản đang có; bản mới tải phía sau, dùng từ lần mở app kế tiếp.
    downloadSeed(pool, seedUrl).catch((e) => console.error("Cập nhật từ điển thất bại, lần mở sau tải lại:", e));
  }
  db.exec({ sql: "ATTACH DATABASE ? AS seed", bind: [seedFile(version)] });
}

self.onmessage = async ({ data: m }: MessageEvent<Request>) => {
  try {
    let result: unknown;
    if (m.op === "init") await init(m.seedUrl);
    else if (m.op === "select") result = select(m.sql, m.params);
    else {
      db.exec({ sql: m.sql, bind: m.params as never });
      result = {
        lastInsertRowid: Number(select("SELECT last_insert_rowid() AS id")[0].id),
        changes: db.changes(),
      };
    }
    post({ id: m.id, result });
  } catch (e) {
    console.error(e);
    post({ id: m.id, error: e instanceof Error ? e.message : String(e) });
  }
};
