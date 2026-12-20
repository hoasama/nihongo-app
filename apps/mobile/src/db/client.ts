import { ref } from "vue";
import type { ExecuteResult, Queryable } from "@nihongo/core/db/queryable";
import type { Request, Response } from "./worker";

type Body = Request extends infer R ? (R extends Request ? Omit<R, "id"> : never) : never;

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
let nextId = 0;

/** Tiến độ tải từ điển lần đầu (0–1); null khi không phải tải. */
export const seedProgress = ref<number | null>(null);

worker.onmessage = ({ data: m }: MessageEvent<Response>) => {
  if ("progress" in m) {
    seedProgress.value = m.progress;
    return;
  }
  const p = pending.get(m.id);
  pending.delete(m.id);
  if ("error" in m) p?.reject(new Error(m.error));
  else p?.resolve(m.result as never);
};
worker.onerror = (e) => {
  for (const p of pending.values()) p.reject(new Error(e.message || "Không chạy được cơ sở dữ liệu."));
  pending.clear();
};

// Kho dữ liệu chỉ mở được ở một trang: rời trang thì nhả ngay, trang được khôi phục thì mở lại từ đầu.
let released = false;
addEventListener("pagehide", () => {
  released = true;
  worker.terminate();
});
const reopen = () => {
  if (released && document.visibilityState === "visible") location.reload();
};
addEventListener("pageshow", reopen);
document.addEventListener("visibilitychange", reopen);

function call<T>(body: Body): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    worker.postMessage({ ...body, id });
  });
}

export const initDb = () =>
  call<void>({ op: "init", seedUrl: new URL("seed.bin", document.baseURI).href });

const db: Queryable = {
  select: <T>(sql: string, params: unknown[] = []) => call<T[]>({ op: "select", sql, params }),
  execute: (sql, params = []) => call<ExecuteResult>({ op: "execute", sql, params }),
};

export const getDb = () => db;
