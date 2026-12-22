// Chạy bản build (dist/) trong Edge/Chrome ẩn với hồ sơ tạm: tải từ điển, tìm, lưu từ, khoá file, offline.
// Dùng: npm run test:mobile (ở gốc repo)
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const DIST = join(import.meta.dirname, "../dist");
const BROWSERS = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
];
const exe = BROWSERS.find((p) => p && existsSync(p));
if (!exe) throw new Error("Không thấy Edge/Chrome. Đặt BROWSER_PATH trỏ tới trình duyệt.");
if (!existsSync(join(DIST, "seed.bin"))) throw new Error("Thiếu dist/seed.bin. Chạy npm run seed:mobile rồi npm run build:mobile.");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
function check(name, ok, info = "") {
  if (!ok) failed++;
  console.log(ok ? "PASS" : "FAIL", name, info);
}

// ---- Web server, dưới đường dẫn con như GitHub Pages ----
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm",
  ".png": "image/png", ".webmanifest": "application/manifest+json",
};
// Chèn vào đầu worker: mở file dữ liệu trong 200 ms đầu đều lỗi, như khi trang cũ chưa nhả khoá.
// File dò thử của thư viện (tên bắt đầu bằng ".") vẫn mở được, nếu không sẽ không tới bước mở kho.
const FLAKY = `{ const p = FileSystemFileHandle.prototype, open = p.createSyncAccessHandle; let t0;
  p.createSyncAccessHandle = function () {
    if (!this.name.startsWith(".") && Date.now() - (t0 ??= Date.now()) < 200) return Promise.reject(new DOMException("giả lập", "NoModificationAllowedError"));
    return open.call(this);
  }; }\n`;
let seedHits = 0;
let flaky = false;
let newVersion = ""; // khác rỗng: worker trả về đòi phiên bản từ điển này
let resumeSeed; // khi có newVersion, seed.bin gửi một nửa rồi treo tới khi gọi hàm này
const SEED_VERSION = JSON.parse(readFileSync(join(import.meta.dirname, "../src/seed.json"), "utf8")).version;
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  const file = pathname.startsWith("/app/") ? pathname.slice(5) || "index.html" : "";
  if (!file || !existsSync(join(DIST, file))) return res.writeHead(404).end();
  if (file === "seed.bin") seedHits++;
  let body = readFileSync(join(DIST, file));
  if (newVersion && /worker-.*\.js$/.test(file)) body = Buffer.from(body.toString().replaceAll(SEED_VERSION, newVersion));
  if (flaky && /worker-.*\.js$/.test(file)) {
    flaky = false; // chỉ cho trang, không để service worker lưu lại bản này
    body = Buffer.concat([Buffer.from(FLAKY), body]);
  }
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "content-length": body.length });
  if (file === "seed.bin" && newVersion) {
    res.write(body.subarray(0, body.length / 2));
    resumeSeed = () => res.end(body.subarray(body.length / 2));
  } else res.end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
const APP = `http://127.0.0.1:${port}/app/`;

// ---- Trình duyệt, điều khiển qua DevTools protocol ----
const profile = mkdtempSync(join(tmpdir(), "nihongo-e2e-"));
const browser = spawn(exe, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

async function connect() {
  for (let i = 0; i < 400; i++, await sleep(50)) {
    try {
      const [p, path] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").trim().split("\n");
      if (path) return new WebSocket(`ws://127.0.0.1:${p.trim()}${path.trim()}`);
    } catch {
      /* trình duyệt chưa ghi file */
    }
  }
  throw new Error("Trình duyệt không khởi động.");
}

// Ghi lại tiến độ tải và thời gian từng truy vấn; window.__sql(câu lệnh) hỏi thẳng worker; window.__failDb = true thì mọi truy vấn trả lỗi.
const PATCH = `{ const Native = Worker; window.__q = [];
  window.Worker = class extends Native {
    sent = {};
    constructor(...a) { super(...a); this.addEventListener("message", ({ data: m }) => {
      if (m.progress) window.__progress = m.progress;
      const s = this.sent[m.id];
      if (s) window.__q.push({ key: s.key, ms: Math.round(performance.now() - s.t), n: m.result?.length, error: m.error });
    });
      window.__sql = (sql) => new Promise((resolve) => {
        const id = "e2e" + Math.random();
        this.addEventListener("message", ({ data: m }) => m.id === id && resolve(m.result));
        super.postMessage({ id, op: "select", sql, params: [] });
      });
    }
    postMessage(m) {
      if (window.__failDb) return void this.dispatchEvent(new MessageEvent("message", { data: { id: m.id, error: "giả lập" } }));
      this.sent[m.id] = { t: performance.now(), key: m.params?.[0] };
      super.postMessage(m);
    }
  }; }`;

let send;
async function openTab() {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: PATCH }, sessionId);
  const js = async (code) => {
    const r = await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (cond, ms = 20000) => {
    const t = Date.now();
    while (!(await js(`return !!(${cond})`).catch(() => false))) {
      if (Date.now() - t > ms) throw new Error(`Chờ quá lâu: ${cond}\n${await js("return document.body.innerText.slice(0, 300)").catch(() => "")}`);
      await sleep(50);
    }
    return Date.now() - t;
  };
  return {
    js,
    until,
    go: (url) => send("Page.navigate", { url }, sessionId),
    close: () => send("Target.closeTarget", { targetId }),
    /** Đánh dấu trang hiện tại, làm `action`, rồi chờ một trang mới có danh sách từ. */
    async renew(action) {
      await js("window.__old = 1");
      await js(action).catch(() => {}); // trang bị thay nên lệnh có thể không trả về
      await until(`!window.__old && ${LIST}`);
    },
    search: (word) =>
      js(`const input = await document.querySelector("ion-searchbar").getInputElement(), n = window.__q.length, t = performance.now();
        input.value = ${JSON.stringify(word)};
        input.dispatchEvent(new Event("input", { bubbles: true }));
        while (window.__q.length === n && performance.now() - t < 20000) await new Promise((r) => setTimeout(r, 10));
        return window.__q.at(-1);`),
  };
}

const LIST = `document.querySelectorAll("ion-list ion-item h2").length > 5`;
// Ionic chuyển aria-label vào nút bên trong shadow DOM; phần trong cập nhật trễ hơn phần ngoài nên xét cả hai.
const button = (label) =>
  `[...document.querySelectorAll("ion-button")].find((b) => !b.disabled && b.shadowRoot?.querySelector("button:not([disabled])")?.getAttribute("aria-label") === "${label}")`;
const SAVE = button("Lưu từ này");
const UNSAVE = button("Bỏ lưu từ này");
const ALERT = `document.querySelector("[role=alert]")`;
const openWord = (tab) => tab.js(`location.hash = "#/dictionary/word/1358280"`); // 食べる

try {
  const ws = await connect();
  await new Promise((r) => (ws.onopen = r));
  const waiting = new Map();
  let lastId = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w?.reject(new Error(m.error.message));
    else w?.resolve(m.result);
  };
  send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      waiting.set(++lastId, { resolve, reject });
      ws.send(JSON.stringify({ id: lastId, method, params, sessionId }));
    });

  let tab = await openTab();
  await tab.go(APP);
  check("tải từ điển lần đầu", true, `${await tab.until(LIST, 60000)} ms`);

  for (const word of ["a", "ăn", "食べる", "taberu", "ăn, uống?"]) {
    const r = await tab.search(word);
    check(`tìm ${word}`, !r.error && r.n > 0 && r.ms < 500, JSON.stringify(r));
  }

  await openWord(tab);
  await tab.until(SAVE);
  await tab.js(`window.__failDb = true; ${SAVE}.click()`);
  await tab.until(`${ALERT}?.textContent.includes("Chưa lưu được")`);
  check("lưu lỗi thì có báo", true);
  await tab.js(`window.__failDb = false; ${SAVE}.click()`);
  await tab.until(UNSAVE);
  check("lưu từ", !(await tab.js(`return !!${ALERT}`)));

  await tab.js(`location.hash = "#/saved"`);
  await tab.until(`[...document.querySelectorAll("ion-item")].some((i) => i.href?.endsWith("/saved/word/1358280")) && document.querySelector("ion-tab-button.tab-selected")?.tab === "saved"`);
  check("tab Đã lưu có từ vừa lưu", true);

  const second = await openTab();
  await second.go(APP);
  await second.until(ALERT);
  check("tab thứ hai báo lỗi thay vì treo", true);
  await second.close();

  await tab.js(`await navigator.serviceWorker.ready; location.hash = "#/"`);
  for (let i = 0; i < 5; i++) await tab.renew("location.reload()");
  check("tải lại liên tục", true);

  await tab.js("window.__old = 1");
  await tab.go(`http://localhost:${port}/app/icon-192.png`);
  await tab.until(`location.hostname === "localhost"`);
  const other = await openTab();
  await other.go(APP);
  await other.until(LIST);
  await other.close();
  await tab.js("history.back()").catch(() => {});
  await tab.until(`location.hostname === "127.0.0.1" && !window.__old && ${LIST}`);
  check("rời trang rồi quay lại", (await tab.search("taberu")).n > 0);

  // Bỏ service worker để nhận worker mà server đã sửa.
  const reloadFresh = `for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    location.reload();`;
  flaky = true;
  await tab.renew(reloadFresh);
  await openWord(tab);
  const kept = await tab.until(UNSAVE, 5000).then(() => true, () => false);
  check("mở kho lỗi lúc đầu không làm mất từ đã lưu", kept && !flaky);
  check("từ điển chỉ tải một lần", seedHits === 1, seedHits);

  newVersion = "e2e000000000";
  await tab.js(`location.hash = "#/"`);
  await tab.renew(reloadFresh);
  await tab.until("window.__progress > 0.4");
  check("có từ điển mới, mạng treo: vẫn dùng được bản cũ", (await tab.search("taberu")).n > 0);
  await openWord(tab);
  await tab.until(UNSAVE);
  await tab.js(`${UNSAVE}.click()`);
  await tab.until(SAVE);
  await tab.js(`${SAVE}.click()`);
  await tab.until(UNSAVE);
  resumeSeed();
  await tab.until(`(await window.__sql("SELECT value FROM settings WHERE key = 'seedVersion'"))[0].value === "${newVersion}"`);
  await tab.js(`location.hash = "#/"`);
  await tab.renew("location.reload()");
  const seedPath = await tab.js(`return (await window.__sql("PRAGMA database_list")).find((d) => d.name === "seed").file`);
  const health = await tab.js(`return (await window.__sql("PRAGMA seed.quick_check"))[0].quick_check`);
  check("lần mở sau dùng từ điển mới, không hỏng", seedPath.includes(newVersion) && health === "ok" && seedHits === 2, `${seedPath} ${health}`);

  await tab.js(`location.hash = "#/"`);
  await tab.renew("location.reload()"); // nạp lại worker gốc và service worker
  await tab.js("await navigator.serviceWorker.ready");
  await tab.close();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  tab = await openTab();
  await tab.go(APP);
  await tab.until(LIST);
  check("offline: tìm", (await tab.search("食べる")).n > 0);
  await openWord(tab);
  await tab.until(UNSAVE);
  check("offline: từ đã lưu còn nguyên", true);

  await tab.js(`window.__failDb = true; location.hash = "#/dictionary/word/1000000"`);
  await tab.until(`document.body.innerText.includes("Không đọc được dữ liệu")`);
  check("đọc lỗi không báo nhầm là thiếu từ", !(await tab.js(`return document.body.innerText.includes("Không tìm thấy từ.")`)));
} catch (e) {
  check("chạy hết kịch bản", false, e.stack);
} finally {
  const exited = new Promise((r) => browser.on("exit", r));
  if (send) await Promise.race([send("Browser.close").catch(() => {}), sleep(2000)]);
  else browser.kill();
  await Promise.race([exited, sleep(5000)]);
  server.close();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (e) {
    console.warn("Chưa xoá được hồ sơ tạm:", e.message);
  }
}
process.exit(failed ? 1 : 0);
