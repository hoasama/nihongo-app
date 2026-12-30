// Chạy bản build (dist/) trong Edge/Chrome ẩn với hồ sơ tạm: tải từ điển, tìm, lưu từ, khoá file, offline.
// Dùng: npm run test:mobile (ở gốc repo)
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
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
const SDK = readdirSync(join(DIST, "assets")).find((f) => /^sdk-.*\.js$/.test(f)); // phần chỉ tải khi cần
const NEW_SDK = "sdk-e2e.js";
let deployed = false; // true: server đã lên bản mới, SDK đổi tên và file tên cũ không còn
const SEED_VERSION = JSON.parse(readFileSync(join(import.meta.dirname, "../src/seed.json"), "utf8")).version;
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  let file = pathname.startsWith("/app/") ? pathname.slice(5) || "index.html" : "";
  if (deployed && file.startsWith("assets/sdk-")) file = file.endsWith(NEW_SDK) ? `assets/${SDK}` : "";
  if (!file || !existsSync(join(DIST, file))) return res.writeHead(404).end();
  if (file === "seed.bin") seedHits++;
  let body = readFileSync(join(DIST, file));
  if (deployed && file === "sw.js") body = Buffer.from(body.toString().replaceAll(SDK, NEW_SDK));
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
const DICT = `${APP}#/dictionary`; // app mở ở màn Hôm nay

// ---- Trình duyệt, điều khiển qua DevTools protocol ----
const profile = mkdtempSync(join(tmpdir(), "nihongo-e2e-"));
// --disable-sync: Edge tự kéo tiện ích của người dùng về hồ sơ thử, chúng mở tab đè lên app làm chuyển màn đứng lại.
const browser = spawn(exe, ["--headless=new", "--disable-gpu", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--remote-debugging-port=0", "--no-first-run", "--disable-sync", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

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
// Trình duyệt ẩn có lúc vẽ rất chậm hoặc ngừng vẽ, mà Ionic chờ nhịp vẽ mới chuyển màn và mở hộp hỏi:
// tắt hiệu ứng chuyển màn, thay nhịp vẽ bằng hẹn giờ.
const PATCH = `{ const Native = Worker; window.__q = []; window.Ionic = { config: { animated: false } }; window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16); window.cancelAnimationFrame = clearTimeout;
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
    send: (method, params) => send(method, params, sessionId),
    go: (url) => send("Page.navigate", { url }, sessionId),
    close: () => send("Target.closeTarget", { targetId }),
    /** Đánh dấu trang hiện tại, làm `action`, rồi chờ một trang mới có danh sách từ. */
    async renew(action) {
      await js("window.__old = 1");
      await js(action).catch(() => {}); // trang bị thay nên lệnh có thể không trả về
      await until(`!window.__old && ${LIST}`);
    },
    search: (word) =>
      js(`const input = document.querySelector('input[aria-label="Tìm từ"]'), n = window.__q.length, t = performance.now();
        input.value = ${JSON.stringify(word)};
        input.dispatchEvent(new Event("input", { bubbles: true }));
        while (window.__q.length === n && performance.now() - t < 20000) await new Promise((r) => setTimeout(r, 10));
        return window.__q.at(-1);`),
  };
}

const LIST = `document.querySelectorAll('a[href*="/dictionary/word/"]').length > 5`;
const button = (label) => `document.querySelector('button[aria-label="${label}"]:not([disabled])')`;
const SAVE = button("Lưu từ này");
const UNSAVE = button("Bỏ lưu từ này");
const ALERT = `document.querySelector("[role=alert]")`;
// Nút trong hộp hỏi đang hiện: hộp vừa tạo còn ẩn mà bấm thì Ionic không đóng được nó.
const inOverlay = (selector) => `[...document.querySelectorAll("${selector}")].find((b) => b.checkVisibility())`;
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
  check("tải từ điển lần đầu", true, `${await tab.until(`location.hash === "#/review" && document.body.innerText.includes("Bắt đầu học thôi!")`, 60000)} ms`);
  await tab.js(`location.hash = "#/dictionary"`);
  await tab.until(LIST);

  // Đi tới, quay lại rồi đi hướng khác, sau đó bấm tab đang mở: phải về trang gốc của tab, không về màn khác trong lịch sử.
  const PAGE = `[...document.querySelectorAll("ion-tabs .ion-page")].filter((p) => getComputedStyle(p).display !== "none").at(-1)`;
  const go = async (code) => {
    await tab.js(code);
    await sleep(500); // chờ hết hiệu ứng chuyển màn
  };
  const goTab = (name) => go(`[...document.querySelectorAll("ion-tab-button")].find((b) => b.tab === "${name}").click()`);
  const goWord = () => go(`${PAGE}.querySelector('a[href*="/word/"]').click()`);
  await goTab("review");
  await goTab("dictionary");
  await go("history.back()");
  await goTab("saved");
  await goTab("dictionary");
  await goWord();
  await goTab("dictionary");
  await goWord();
  await go(`${PAGE}.querySelector("ion-back-button").click()`);
  await goTab("review");
  await goTab("dictionary");
  await goWord();
  await goTab("dictionary");
  const root = await tab.js("return location.hash");
  check("bấm tab đang mở thì về trang gốc", root === "#/dictionary", root);

  for (const word of ["an", "ăn", "食べる", "taberu", "ăn, uống?", "偶々"]) {
    const r = await tab.search(word);
    check(`tìm ${word}`, !r.error && r.n > 0 && r.ms < 500, JSON.stringify(r));
  }
  const oneLetter = await tab.js(`const i = document.querySelector('input[aria-label="Tìm từ"]'); i.value = "a"; i.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300)); return !window.__q.some((x) => x.key === '"a"*') && ${LIST}`);
  check("gõ một chữ cái thì chưa tìm, vẫn hiện danh sách", oneLetter);

  await openWord(tab);
  await tab.until(SAVE);
  await tab.js(`window.__failDb = true; ${SAVE}.click()`);
  await tab.until(`document.querySelector("ion-toast")?.message?.includes("Chưa lưu được")`);
  check("lưu lỗi thì có báo", true);
  await tab.until(SAVE);
  await tab.js(`window.__failDb = false; ${SAVE}.click()`);
  await tab.until(UNSAVE);
  check("lưu từ", true);

  await tab.js(`location.hash = "#/saved"`);
  await tab.until(`document.querySelector("ion-item-sliding .word")?.textContent === "食べる" && document.querySelector("ion-tab-button.tab-selected")?.tab === "saved"`);
  check("tab Đã lưu có từ vừa lưu", true);

  // Mỗi màn: [đường dẫn, điều kiện đã hiện nội dung]
  const text = (t) => `document.body.innerText.normalize("NFC").includes(${JSON.stringify(t)})`;
  const SCREENS = [
    ["kanji", `document.querySelectorAll('a[href*="/kanji/kanji/"]').length === 84`],
    ["learn/grammar", `document.querySelectorAll('a[href*="/learn/grammar/"]').length > 50`],
    ["learn/grammar/1", `${text("Các thể")} && ${text("じゃありませんでした")}`],
    ["learn", `${text("Học tiếp")} && ${text("〜は〜です")}`],
    ["learn/conjugation", `document.querySelectorAll('a[href*="/learn/conjugation/verb/"]').length > 25`],
    ["learn/reading", `document.querySelectorAll('a.item[href*="/learn/reading/"]').length === 7`],
    ["learn/reading/n5-watashi-no-ichinichi", text("Mỗi sáng tôi dậy lúc 6 giờ.")],
    ["review/settings", `${text("Mục mới mỗi ngày")} && ${text("46 MB")} && ${text("Chưa sao lưu lần nào")}`],
    ["review", `${text("Bắt đầu học thôi!")} && document.querySelectorAll(".pick").length === 5`],
  ];
  for (const [path, ready] of SCREENS) {
    await tab.js(`location.hash = "#/${path}"`);
    check(`màn ${path}`, true, `${await tab.until(ready)} ms`);
  }
  // Người mới: chọn cấp thì hiện ba mảng để chọn, đổi tab xem cấp khác được.
  const LEVEL_TABS = (attr) => `[...document.querySelectorAll(".today ~ .seg button${attr}")].map((b) => b.textContent.trim()).join()`;
  const pickLevel = (l) => go(`[...document.querySelectorAll(".today ~ .seg button")].find((b) => b.textContent.trim() === "${l}").click()`);
  await go(`document.querySelector(".pick").click()`);
  await tab.until(`${text("Bạn muốn học gì trước?")} && document.querySelectorAll(".level .go").length === 3`);
  await pickLevel("N4");
  await tab.until(`document.querySelector('.level [aria-label="Học N4 Từ vựng"]') && ${LEVEL_TABS('[aria-pressed=true]')} === "N4" && !document.querySelector(".today ~ .seg .mark")`);
  check("người mới chọn cấp, đổi tab xem cấp khác được", true);

  // Luyện chia thể: trả lời sai rồi sang câu tiếp.
  await tab.js(`location.hash = "#/learn/conjugation/verb/te"`);
  const ANSWER = `document.querySelector('input[aria-label="Câu trả lời"]')`;
  await tab.until(`${text("書いて")} && ${ANSWER}`);
  const submit = `${ANSWER}.form.requestSubmit()`;
  // Bàn phím Nhật: chữ còn gạch chân (chưa xác nhận) cũng phải bấm Kiểm tra được.
  const compose = (input, v) => `{ const i = ${input}; i.dispatchEvent(new CompositionEvent("compositionstart")); i.value = "${v}"; i.dispatchEvent(new Event("input", { bubbles: true })); }`;
  const canSubmit = (input) => `!${input}.form.querySelector("[type=submit]").disabled`;
  await tab.js(compose(ANSWER, "x"));
  await tab.until(canSubmit(ANSWER));
  await tab.js(submit);
  await tab.until(`${text("Chưa đúng")}`);
  await tab.js(submit);
  await tab.until(`!${text("Chưa đúng")} && ${ANSWER}.value === "" && document.activeElement === ${ANSWER}`);
  check("luyện chia thể: chấm rồi sang câu tiếp", true);
  // Làm sai nốt 9 câu còn lại, ghi đáp án đúng; lượt hỏi lại thì trả lời đúng hết.
  const seen = await tab.js(`const wait = () => new Promise((r) => setTimeout(r, 30)); const input = () => ${ANSWER};
    const send = async (v) => { if (v) { input().value = v; input().dispatchEvent(new Event("input", { bubbles: true })); await wait(); } input().form.requestSubmit(); await wait(); };
    const word = () => input().form.querySelector(".base").textContent;
    const forms = {}; const read = () => { const f = input().form.querySelector(".form").cloneNode(true); f.querySelectorAll("rt").forEach((e) => e.remove()); return f.textContent; };
    for (let i = 0; i < 9; i++) { await send("x"); forms[word()] = read(); await send(); }
    const total = input().form.querySelector(".top").innerText.trim(); const missed = word();
    await send("x"); forms[missed] = read(); await send();
    for (let i = 0; i < 10; i++) { await send(forms[word()] ?? "?"); await send(); }
    return Object.keys(forms).length + " " + total;`);
  await tab.until(`${text("Đúng 0/10")} && ${text("Làm lượt nữa")}`);
  await go(`document.querySelector(".finish .main-btn").click()`);
  await tab.until(`${text("1/10")} && document.activeElement === ${ANSWER}`);
  check("luyện chia thể: lượt 10 từ, câu sai hỏi lại, làm lượt nữa", seen === "10 11/20", seen);

  // Tạo bài đọc bằng AI (API giả): lỗi thì báo, được thì mở bài mới, còn sau khi tải lại, xoá được.
  await tab.js(`location.hash = "#/learn/reading"`);
  await tab.until(`document.querySelector(".new")`);
  await sleep(500);
  await tab.js(`document.querySelector(".new").click()`);
  const TOPIC = `document.querySelector('input[aria-label="Chủ đề"]')`;
  await tab.until(TOPIC);
  await sleep(500);
  await tab.js(compose(TOPIC, "chợ"));
  await tab.until(canSubmit(TOPIC));
  check("đang gõ dở vẫn bấm được nút", true);
  const reading = { titleJp: "{市場|いちば}", titleVi: "Chợ thử", sentences: [{ jp: "{市場|いちば}へ{行|い}きます。", vi: "Tôi đi chợ thử." }] };
  await tab.js(`window.__fetch = window.fetch; window.__status = 400;
    window.fetch = async (url, init) => { window.__sent = { url: String(url), key: init.headers["x-goog-api-key"] };
      return new Response(${JSON.stringify(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(reading) }] } }] }))}, { status: window.__status }); };
    const set = (el, v) => { el.value = v; for (const t of ["input", "change"]) el.dispatchEvent(new Event(t, { bubbles: true })); };
    set(${TOPIC}, "đi chợ"); set(document.querySelector('input[type="password"]'), "khoa-thu"); ${TOPIC}.form.requestSubmit()`);
  await tab.until(`${text("Lỗi API 400")} && !${text("Đang tạo…")}`);
  check("tạo bài lỗi thì báo, giữ chủ đề", (await tab.js(`return ${TOPIC}.value`)) === "đi chợ");
  await go(`${PAGE}.querySelector("ion-back-button").click()`);
  await tab.until(`location.hash === "#/learn/reading" && !document.querySelector("a.status")`);
  check("xem lỗi rồi thì danh sách không báo lại", true);
  await go(`document.querySelector(".new").click()`);
  await tab.until(TOPIC);
  await tab.js(`window.__status = 200; ${compose(TOPIC, "đi chợ")} ${TOPIC}.form.requestSubmit()`);
  await tab.until(`location.hash.includes("/learn/reading/gen-") && ${text("Tôi đi chợ thử.")}`);
  const sent = await tab.js(`window.fetch = window.__fetch; return window.__sent`);
  check("tạo bài xong thì mở bài", sent.key === "khoa-thu" && !sent.url.includes("khoa-thu"), sent.url);
  await sleep(700);
  await go(`${PAGE}.querySelector("ion-back-button").click()`);
  const backTo = await tab.js("return location.hash");
  check("quay lại từ bài mới về danh sách", backTo === "#/learn/reading", backTo);
  await tab.js("window.__old = 1; location.reload()").catch(() => {});
  await tab.until(`!window.__old && ${text("Chợ thử")}`);
  await tab.js(`document.querySelector('a[href*="/learn/reading/gen-"]').click()`);
  await tab.until(`document.querySelector(".delete")`);
  await sleep(500);
  await tab.js(`document.querySelector(".delete").click()`);
  await tab.until(`${inOverlay("ion-alert .alert-button-role-destructive")}`);
  await sleep(500);
  await tab.js(`${inOverlay("ion-alert .alert-button-role-destructive")}.click()`);
  await tab.until(`location.hash === "#/learn/reading" && !document.querySelector('a[href*="/learn/reading/gen-"]') && localStorage.getItem("reading.generated") === "[]"`);
  check("bài AI còn sau khi tải lại, xoá được", true);

  await tab.js(`location.hash = "#/kanji"`);
  for (const [hanViet, literal] of [["phát", "発"], ["lục", "緑"], ["hắc", "黒"], ["vi", "微"], ["ác", "握"]]) {
    await tab.js(`const i = document.querySelector('input[aria-label="Tìm kanji"]'); i.value = "${hanViet}"; i.dispatchEvent(new Event("input", { bubbles: true }))`);
    await tab.until(`[...document.querySelectorAll(".cell .literal")].some((e) => e.textContent === "${literal}")`);
  }
  check("tìm kanji theo âm Hán-Việt", true);
  const kanjiId = await tab.js(`return (await window.__sql("SELECT id FROM kanji WHERE literal = '右'"))[0].id`);
  await tab.js(`location.hash = "#/kanji/kanji/${kanjiId}"`);
  await tab.until(`${text("Nét 5/5")} && ${text("口 Khẩu (bộ số 30)")}`);
  await tab.js(`${button("Lùi một nét")}.click()`);
  await tab.until(text("Nét 4/5"));
  check("chi tiết kanji: bộ thủ, thứ tự nét", true);
  for (const [literal, radical] of [["所", "戸 Hộ (bộ số 63)"], ["静", "青 Thanh (bộ số 174)"], ["黄", "黄 Hoàng (bộ số 201)"], ["黙", "黒 Hắc (bộ số 203)"]]) {
    const id = await tab.js(`return (await window.__sql("SELECT id FROM kanji WHERE literal = '${literal}'"))[0].id`);
    await tab.js(`location.hash = "#/kanji/kanji/${id}"`);
    await tab.until(text(radical));
  }
  check("bộ thủ dạng chữ cũ vẫn có tên", true);

  // Ôn các từ đã lưu: một từ có hai thẻ, "Lại" thì thẻ quay lại cuối phiên.
  await tab.js(`location.hash = "#/saved"`);
  const START = `[...document.querySelectorAll(".main-btn")].find((b) => b.textContent.includes("Ôn 2 thẻ"))`;
  await tab.until(START);
  await tab.js(`${START}.click()`);
  const flips = []; // số hiệu ứng đang chạy trên thẻ: ngay sau khi lật, và sau khi sang thẻ khác
  const review = async (grade, after) => {
    await tab.until(`document.querySelector(".hint")`);
    await sleep(450); // chân màn bỏ qua cú chạm ngay sau khi đổi nút
    flips.push(await tab.js(`const p = document.querySelector(".hint").closest(".ion-page"), n = p.querySelector(".flash").getAnimations().length; p.querySelector(".main-btn").click(); return n + "→" + p.querySelector(".flash").getAnimations().length`));
    await tab.until(`document.querySelector(".grades .${grade}")`);
    await tab.js(`document.querySelector(".grades .good").click()`); // lần chạm thứ hai của cú chạm đúp: không được tính
    await sleep(450);
    await tab.js(`document.querySelector(".grades .${grade}").click()`);
    await tab.until(`${text(after)} && !document.querySelector(".grades")`);
  };
  await review("again", "Còn 2 thẻ");
  await review("good", "Còn 1 thẻ");
  check("lật thẻ có hiệu ứng, sang thẻ mới thì không", flips.join() === "0→1,0→1", flips.join());
  await tab.js(`await window.__sql("UPDATE cards SET due = '2000-01-01' WHERE interval_days > 0")`); // thẻ kia lại đến hạn trong lúc ôn
  await review("good", "Còn 1 thẻ cần ôn.");
  await sleep(450);
  await tab.js(`document.querySelector(".finish").closest(".ion-page").querySelector(".main-btn").click()`); // Ôn tiếp
  check("còn thẻ thì chưa có hoa", await tab.js(`return !document.querySelector(".petals")`));
  await review("good", "Xong rồi!");
  // Cánh hoa phủ đúng khung màn ôn, không chặn chạm, không làm màn cuộn được; chạm bông hoa thì rơi lại.
  const petals = await tab.js(`const p = document.querySelector(".petals"), a = p.getBoundingClientRect(), b = p.closest(".ion-page").getBoundingClientRect();
    const s = await document.querySelector(".finish").closest("ion-content").getScrollElement(); const pass = getComputedStyle(p).pointerEvents === "none";
    document.querySelector(".finish .bloom").click(); await new Promise((r) => setTimeout(r, 50));
    return { n: p.children.length, box: [a.left, a.top, a.width, a.height].join() === [b.left, b.top, b.width, b.height].join(), pass, scroll: s.scrollHeight - s.clientHeight, again: document.querySelectorAll(".petals").length === 1 && document.querySelector(".petals") !== p };`);
  check("ôn xong thì cánh hoa rơi", petals.n === 7 && petals.box && petals.pass && petals.scroll <= 0 && petals.again, JSON.stringify(petals));
  const reviews = await tab.js(`return (await window.__sql("SELECT group_concat(rating) r FROM reviews"))[0].r`);
  check("ôn flashcard ghi đúng 4 lượt, còn thẻ thì ôn tiếp", reviews === "again,good,good,good", reviews);
  await sleep(450);
  await tab.js(`document.querySelector(".finish").closest(".ion-page").querySelector(".main-btn").click()`);
  await tab.until(`${text("Hôm nay đã ôn xong")} && !document.querySelector(".finish")`);
  check("ôn xong quay về mục đã lưu", true);

  // Ngữ pháp: đánh dấu đã học → danh sách đổi theo → ôn điền chỗ trống → tiến độ → bỏ đánh dấu.
  await goTab("learn");
  await tab.js(`location.hash = "#/learn/grammar/5"`);
  const LEARN = `[...document.querySelectorAll(".learned .main-btn")].find((b) => b.offsetParent)`;
  await tab.until(LEARN);
  await tab.js(`${LEARN}.click()`);
  await tab.until(text("Đã đưa vào ôn"));
  await tab.js(`location.hash = "#/learn/grammar"`);
  await tab.until(`${text("Đã học 1 / 75")} && !document.querySelector(".summary").innerText.includes("Thuộc") && document.querySelector(".next .name")?.textContent.startsWith("1. ") && document.querySelector(".tag.learned")?.textContent === "Đã học"`);
  check("đánh dấu đã học thì danh sách đổi theo", true);
  const find = (v) => tab.js(`const i = document.querySelector('input[aria-label="Tìm mẫu ngữ pháp"]'); i.value = "${v}"; i.dispatchEvent(new Event("input", { bubbles: true }))`);
  await find("teoku");
  await tab.until(`[...${PAGE}.querySelectorAll(".item .title, .item .tag")].map((e) => e.textContent).join() === "〜ておく,N4"`);
  await find("");
  await tab.until(text("Đã học 1 / 75"));
  check("tìm ngữ pháp bằng romaji ở mọi cấp", true);
  await tab.js(`location.hash = "#/review"`);
  await tab.until(text("1 thẻ cần ôn"));
  await tab.js(`location.hash = "#/review/session/all"`);
  await tab.until(`${text("＿＿＿")} && !${text("〜も")}`);
  await review("good", "Xong rồi!");
  check("ôn ngữ pháp điền chỗ trống", true);
  // Ôn riêng ngữ pháp: trắc nghiệm. Không nhớ thì hiện đáp án và hỏi lại cuối lượt, chọn đúng thì xong.
  await tab.js(`await window.__sql("UPDATE cards SET due = '2000-01-01' WHERE item_type = 'grammar'")`);
  await sleep(450);
  await go(`document.querySelector(".finish").closest(".ion-page").querySelector(".main-btn").click()`);
  await tab.until(text("1 thẻ cần ôn"));
  await go(`document.querySelector(".today .start").click()`);
  await tab.until(`location.hash === "#/review/session/grammar" && ${text("Điền vào chỗ trống")} && document.querySelectorAll(".options button").length === 4 && !document.querySelector(".why")`);
  await sleep(450);
  await tab.js(`const foot = document.querySelector(".skip").closest(".foot"); for (let n = 0; n < 2; n++) { foot.querySelector("button").click(); await new Promise((r) => setTimeout(r, 50)); }`); // chạm đúp
  await tab.until(`${text("Đáp án là も")} && ${text("Câu này sẽ quay lại ở cuối phiên ôn.")} && document.querySelector(".options .right").textContent === "も"`);
  await sleep(450);
  await go(`document.querySelector(".why").closest(".ion-page").querySelector(".foot .main-btn").click()`);
  await tab.until(`${text("2/2")} && !document.querySelector(".why")`);
  await tab.js(`[...document.querySelectorAll(".options button")].find((b) => b.textContent === "も").click()`);
  await tab.until(text("Đúng rồi!"));
  await sleep(450);
  await go(`document.querySelector(".why").closest(".ion-page").querySelector(".foot .main-btn").click()`);
  await tab.until(`${text("Xong ngữ pháp hôm nay")} && ${text("1 mẫu · đúng ngay 0 mẫu")}`);
  const graded = await tab.js(`return (await window.__sql("SELECT group_concat(rating) r FROM (SELECT rating FROM reviews ORDER BY id DESC LIMIT 2)"))[0].r`);
  check("trắc nghiệm ngữ pháp: không nhớ thì hỏi lại, đúng thì xong", graded === "good,again", graded);
  await tab.js(`await window.__sql("UPDATE cards SET lapses = 3 WHERE item_type = 'grammar'")`);
  await sleep(450);
  await go(`document.querySelector(".finish").closest(".ion-page").querySelector(".main-btn").click()`);
  await tab.until(`${text("Đã ôn xong hôm nay")} && /Lượt tới: \\d+ thẻ vào (ngày mai|thứ |Chủ Nhật)/.test(document.querySelector(".today").innerText.normalize("NFC")) && document.querySelector(".legend") && document.querySelector('.progress[aria-label^="Chuỗi 1 ngày"]') && ${LEVEL_TABS(":has(.mark)")} === "N5"`);
  // Hoa ở màn Hôm nay: rơi hết hoặc sang tab khác giữa chừng thì cánh hoa bị gỡ, quay lại không tự rơi.
  const tapBloom = () => tab.js(`document.querySelector(".today .bloom").click(); await new Promise((r) => setTimeout(r, 300)); return document.querySelectorAll(".petals svg").length`);
  const fell = [await tapBloom()];
  await tab.until(`!document.querySelector(".petals")`);
  fell.push(await tapBloom());
  await goTab("kanji");
  await tab.until(`!document.querySelector(".petals")`);
  await goTab("review");
  await sleep(300);
  fell.push(await tab.js(`return document.querySelectorAll(".petals").length`));
  check("quay lại màn Hôm nay thì hoa không tự rơi", fell.join() === "7,7,0", fell.join());
  await pickLevel("N5");
  await tab.until(`document.querySelector('.level [aria-label="Học N5 Từ vựng"]')`);
  check("ngữ pháp tiếp theo đúng cấp", (await tab.js(`return document.querySelector('.go[aria-label^="Học ngữ pháp"]').getAttribute("href")`)) === "#/review/grammar/1");
  await pickLevel("N4");
  await tab.until(`document.querySelectorAll('.level [aria-label*="N4"]').length === 3`);
  await tab.js("window.__old = 1; location.reload()").catch(() => {});
  await tab.until(`!window.__old && document.querySelectorAll('.level [aria-label*="N5"]').length === 3 && ${LEVEL_TABS('[aria-pressed=true]')} === "N5"`);
  check("mở lại app thì chọn sẵn cấp học gần nhất", true);
  await go(`document.querySelector(".progress").click()`);
  await tab.until(`${text("Đã học 1 / 75")} && ${text("Quên 3 lần")} && document.querySelectorAll(".week li").length === 7 && document.querySelectorAll(".branch li").length === 7 && document.querySelectorAll(".branch .flower").length === 1 && document.querySelector(".branch .today .flower")`);
  await go(`document.querySelector(".weak").click()`);
  await tab.until(`location.hash === "#/review/grammar/5" && ${text("Đã đưa vào ôn")}`);
  check("trang tiến độ, mở mục hay quên", true);
  await tab.js(`[...document.querySelectorAll(".learned .more")].find((b) => b.offsetParent).click()`);
  await tab.until(`${inOverlay("ion-alert .alert-button-role-destructive")}`);
  await sleep(500);
  await tab.js(`${inOverlay("ion-alert .alert-button-role-destructive")}.click()`);
  await tab.until(`${LEARN} && (await window.__sql("SELECT count(*) n FROM cards WHERE item_type = 'grammar'"))[0].n === 0`);
  check("bỏ đánh dấu có hỏi lại, xoá thẻ", true);
  // Học nốt mẫu cuối của N5; chạm đúp trúng nút bỏ đánh dấu thì chỉ hiện hộp hỏi.
  await tab.js(`await window.__sql("INSERT INTO cards (deck_id, item_type, item_id, direction, due) SELECT d.id, 'grammar', g.id, 'production', datetime('now') FROM grammar g JOIN decks d ON d.kind = 'jlpt_grammar' AND d.level = 'N5' WHERE g.jlpt_level = 'N5' AND g.id <> 5")`);
  await tab.js(`${LEARN}.click()`);
  await tab.until(text("Đã đưa vào ôn"));
  await tab.js(`[...document.querySelectorAll(".learned .more")].find((b) => b.offsetParent).click()`);
  await tab.until(`${inOverlay("ion-alert .alert-button-role-cancel")}`);
  await sleep(500);
  await go(`${inOverlay("ion-alert .alert-button-role-cancel")}.click()`);
  check("mẫu chưa ôn cũng hỏi trước khi bỏ đánh dấu", (await tab.js(`return (await window.__sql("SELECT count(*) n FROM cards WHERE item_type = 'grammar'"))[0].n`)) === 75);
  await goTab("learn");
  await tab.js(`location.hash = "#/learn"`);
  await tab.until(text("Ngữ pháp N4 · Bài 1"));
  check("học hết N5 thì gợi ý N4", true);
  await tab.js(`await window.__sql("DELETE FROM cards WHERE item_type = 'grammar'")`);

  // "Học" chỉ gồm thẻ mới, "Ôn" chỉ gồm thẻ đến hạn; mục chưa chấm vẫn là mới, mục đã chấm một chiều thì chiều kia vào phần cần ôn.
  await tab.js(`await window.__sql("INSERT INTO cards (deck_id, item_type, item_id, direction, due, created_at) SELECT d.id, 'kanji', k.id, 'recognition', '2000-01-01', '2000-01-01' FROM kanji k JOIN decks d ON d.kind = 'jlpt_kanji' AND d.level = 'N5' WHERE k.jlpt_level = 'N5' LIMIT 3")`);
  await goTab("review");
  const GO = (label) => `${PAGE}.querySelector('.go[aria-label="${label}"]')`;
  await tab.until(GO("Học N5 Kanji"));
  await go(`${GO("Học N5 Kanji")}.click()`);
  await tab.until(text("Kanji mới 1/10"));
  await go(`document.querySelector('.ico[aria-label="Dừng ôn"]').click()`);
  await tab.until(`${text("3 thẻ cần ôn")} && [...document.querySelectorAll(".today .part")].some((d) => d.textContent === "Kanji3 thẻ") && ${text("10 kanji mới · khoảng 10 phút")}`);
  await go(`${GO("Học N5 Kanji")}.click()`);
  // Xem 10 mục rồi mới hỏi; chạm đúp chỉ tính một lần.
  const cards = [];
  const badAudio = [];
  for (let i = 1; i <= 10; i++) {
    await tab.until(text(`Kanji mới ${i}/10`));
    cards.push(await tab.js(`return document.querySelector(".flash .jp").textContent + [...document.querySelectorAll(".flash .readings > .muted")].map((e) => e.textContent).join() + (document.querySelector('.flash .example .hl') && document.querySelector('.flash [aria-label="Nghe câu ví dụ"]') ? " câu" : "")`));
    // Mỗi dòng On / Kun có một nút loa ở cuối, đọc đúng các âm của dòng; các nút không chồng lên nhau, không tràn màn.
    badAudio.push(...await tab.js(`const said = [], old = speechSynthesis.speak; speechSynthesis.speak = (u) => said.push(u.text);
      const btns = [...document.querySelectorAll(".flash .readings button")];
      const want = btns.map((b) => b.closest("[lang=ja]").textContent.replace(/[()\\s-]/g, ""));
      btns.forEach((b) => b.click()); speechSynthesis.speak = old;
      const box = btns.map((b) => b.getBoundingClientRect());
      const ok = btns.length === 2 && said.join() === want.join() && !document.querySelector(".flash .jp button")
        && box.every((b) => b.width === 44 && b.height === 44 && b.right <= innerWidth) && (box[0].bottom <= box[1].top + 1 || box[0].right <= box[1].left || box[1].right <= box[0].left);
      return ok ? [] : [document.querySelector(".flash .jp").textContent + " " + said + " / " + want + " " + box.map((b) => [b.left, b.top, b.right, b.bottom].map(Math.round))];`));
    await sleep(450);
    await tab.js(`for (let n = 0; n < 2; n++) { document.querySelector(".foot .main-btn").click(); await new Promise((r) => setTimeout(r, 50)); }`);
  }
  await tab.until(text("Xem xong 10 kanji mới!"));
  await sleep(450);
  await go(`document.querySelector(".foot .main-btn").click()`);
  await tab.until(`${text("Còn 20 thẻ")} && document.querySelector(".hint")`);
  check("mặt trước thẻ kanji không có nút loa, kẻo lộ cách đọc", await tab.js(`return !document.querySelector(".flash button")`));
  check("thẻ kanji: loa ở cuối dòng On và Kun, đọc đúng âm của dòng", !badAudio.length, badAudio.join(" | "));
  check("thẻ kanji tách On/Kun, có câu ví dụ", cards.every((x) => x.includes("On,Kun")) && cards.filter((x) => x.endsWith("câu")).length === 9, cards.join(" ")); // 九: từ điển chỉ có câu viết ９つ
  check("thẻ có tag cấp ở góc trên phải", await tab.js(`const t = document.querySelector(".flash .level"), a = t.getBoundingClientRect(), b = t.closest(".flash").getBoundingClientRect(); return t.textContent === "N5" && a.top - b.top === 16 && b.right - a.right === 16`));
  check("xem 10 mục mới, báo xem xong rồi mới hỏi thẻ, chạm đúp không nhảy cóc", true);
  await review("good", "Còn 19 thẻ");
  await go(`document.querySelector('.ico[aria-label="Dừng ôn"]').click()`);
  await tab.until(`${text("4 thẻ cần ôn")} && ${text("9 kanji mới")}`);
  await go(`${PAGE}.querySelector(".start").click()`);
  await tab.until(text("Còn 4 thẻ"));
  await go(`document.querySelector('.ico[aria-label="Dừng ôn"]').click()`);
  check("học thẻ mới và ôn thẻ đến hạn là hai lượt riêng, chấm rồi mới tính", true);
  check("một loại có thẻ thì không có ôn riêng", await tab.js(`return !document.querySelector(".today a.part")`));
  // Hai loại cùng đến hạn: ôn riêng kanji thì không lẫn từ vựng.
  await tab.js(`await window.__sql("UPDATE cards SET due = '2000-01-01' WHERE item_type = 'word'")`);
  await goTab("saved");
  await goTab("review");
  await tab.until(`${text("6 thẻ cần ôn")} && document.querySelectorAll(".today a.part").length === 2`);
  await go(`document.querySelector('.today a[href="#/review/session/kanji"]').click()`);
  await tab.until(text("Còn 4 thẻ"));
  await go(`document.querySelector('.ico[aria-label="Dừng ôn"]').click()`);
  check("ôn riêng một loại", true);
  // Học lại Kanji N5 từ đầu: chưa chọn phần nào thì không xoá, chọn rồi thì chỉ xoá kanji.
  const COUNT = `(await window.__sql("SELECT group_concat(item_type || n) c FROM (SELECT item_type, count(*) n FROM cards GROUP BY item_type)"))[0].c`;
  const before = await tab.js(`return ${COUNT}`);
  const AGAIN = `document.querySelector("ion-alert .alert-button-role-destructive")`;
  await sleep(450);
  await go(`document.querySelector(".progress").click()`);
  await tab.until(`${PAGE}.querySelector(".reset")`);
  await tab.js(`${PAGE}.querySelector(".reset").click()`);
  await tab.until(AGAIN);
  await sleep(500);
  await tab.js(`${AGAIN}.click()`);
  await sleep(500);
  const untouched = await tab.js(`return !!${AGAIN} && ${COUNT}`);
  await tab.js(`[...document.querySelectorAll("ion-alert .alert-checkbox")].find((b) => b.innerText.includes("Kanji")).click()`);
  await tab.js(`${AGAIN}.click()`);
  await tab.until(`!${AGAIN} && ${text("Đã học 0 / 84")}`);
  const after = await tab.js(`return ${COUNT}`);
  check("học lại từ đầu chỉ xoá phần đã chọn", untouched === before && before.includes("kanji") && after === before.split(",").filter((c) => !c.startsWith("kanji")).join(), `${before} → ${after}`);

  // Cài đặt: áp dụng ngay và còn sau khi tải lại; sao lưu, xoá hết rồi khôi phục được y nguyên.
  const openSettings = () => go(`${PAGE}.querySelector(".settings").click()`);
  await goTab("review");
  await openSettings();
  const OPTION = (label) => `[...${PAGE}.querySelectorAll(".seg button")].find((b) => b.textContent.trim() === "${label}")`;
  const DARK = `document.documentElement.classList.contains("ion-palette-dark")`;
  await tab.until(`location.hash === "#/review/settings" && ${OPTION("Tối")}`);
  await go(`${OPTION("Sáng")}.click()`);
  const light = await tab.js(`return !${DARK} && getComputedStyle(document.body).backgroundColor`);
  await go(`${OPTION("Tối")}.click()`);
  const dark = await tab.js(`return ${DARK} && getComputedStyle(document.body).backgroundColor`);
  check("đổi giao diện sáng / tối", light === "rgb(248, 245, 242)" && dark === "rgb(39, 42, 58)", `${light} ${dark}`);
  await go(`${PAGE}.querySelector('[aria-label="Mục mới mỗi ngày"] [aria-label="Giảm"]').click(); ${OPTION("Nhật → Việt")}.click(); [...${PAGE}.querySelectorAll("[role=switch]")].find((b) => b.textContent.startsWith("Furigana")).click()`);
  await go(`${PAGE}.querySelector(".row").click()`);
  await tab.until(inOverlay("ion-alert .alert-checkbox"));
  await sleep(500);
  await go(`for (const b of document.querySelectorAll("ion-alert .alert-checkbox")) if ((b.getAttribute("aria-checked") === "true") !== /N4|N3/.test(b.innerText)) b.click(); [...document.querySelectorAll("ion-alert .alert-button")].at(-1).click()`);
  await tab.until(`[...${PAGE}.querySelectorAll(".chip")].map((e) => e.textContent).join() === "N4,N3"`);
  await tab.js("window.__old = 1; location.reload()").catch(() => {});
  await tab.until(`!window.__old && ${text("Mục mới mỗi ngày")}`);
  const saved = await tab.js(`return [${DARK}, document.documentElement.classList.contains("no-furigana"), ${PAGE}.querySelector('[aria-label="Mục mới mỗi ngày"] span').textContent, ${OPTION("Nhật → Việt")}.ariaPressed].join()`);
  check("cài đặt còn sau khi tải lại", saved === "true,true,5,true", saved);
  await go(`${PAGE}.querySelector("ion-back-button").click()`);
  await tab.until(`${LEVEL_TABS("")} === "N4,N3" && ${text("5 từ mới · khoảng 3 phút")}`);
  check("màn Hôm nay theo cấp và số mục mới trong Cài đặt", true);
  await openSettings();
  await tab.until(`location.hash === "#/review/settings" && ${OPTION("Tối")}`);
  const ALL = `(await window.__sql("SELECT (SELECT count(*) FROM cards) || '/' || (SELECT count(*) FROM reviews) || '/' || (SELECT count(*) FROM bookmarks) c"))[0].c`;
  const full = await tab.js(`return ${ALL}`);
  const ROW = (label) => `[...${PAGE}.querySelectorAll("button.row")].find((b) => b.innerText.normalize("NFC").startsWith("${label}"))`;
  const backup = await tab.js(`const old = URL.createObjectURL; let file; URL.createObjectURL = (f) => old.call(URL, (file = f)); HTMLAnchorElement.prototype.click = () => {};
    ${ROW("Sao lưu")}.click(); while (!file) await new Promise((r) => setTimeout(r, 20)); return file.text();`);
  await tab.until(text("Lần cuối: "));
  await go(`${ROW("Xoá toàn bộ")}.click()`);
  await tab.until(inOverlay("ion-alert .alert-button-role-destructive"));
  await sleep(500);
  await go(`${inOverlay("ion-alert .alert-button-role-destructive")}.click()`);
  const wiped = await tab.js(`return ${ALL}`);
  const pickFile = (body) => tab.js(`const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(body)}], "x.json")); const i = ${PAGE}.querySelector("input[type=file]"); i.files = d.files; i.dispatchEvent(new Event("change"));`);
  await pickFile("{}");
  await tab.until(text("File này không phải bản sao lưu của app."));
  await sleep(500);
  await go(`${inOverlay("ion-alert .alert-button")}.click()`);
  await pickFile(backup);
  await tab.until(inOverlay("ion-alert .alert-button-role-destructive"));
  await sleep(500);
  await tab.js(`window.__old = 1; ${inOverlay("ion-alert .alert-button-role-destructive")}.click()`);
  await tab.until(`!window.__old && ${text("Mục mới mỗi ngày")}`);
  const restored = await tab.js(`return ${ALL}`);
  check("sao lưu, xoá toàn bộ, khôi phục", wiped === "0/0/0" && restored === full && full !== wiped && !backup.includes("seedVersion"), `${full} → ${wiped} → ${restored}`);

  await tab.js(`[...document.querySelectorAll("ion-tab-button")].find((b) => b.tab === "dictionary").click()`);
  await tab.until(`location.hash.startsWith("#/dictionary") && document.querySelector("ion-tab-button.tab-selected")?.tab === "dictionary"`);

  const second = await openTab();
  await second.go(DICT);
  await second.until(ALERT);
  check("tab thứ hai báo lỗi thay vì treo", true);
  await second.close();

  await tab.js(`await navigator.serviceWorker.ready; location.hash = "#/dictionary"`);
  for (let i = 0; i < 5; i++) await tab.renew("location.reload()");
  check("tải lại liên tục", true);

  await tab.js("window.__old = 1");
  await tab.go(`http://localhost:${port}/app/icon-192.png`);
  await tab.until(`location.hostname === "localhost"`);
  const other = await openTab();
  await other.go(DICT);
  await other.until(LIST);
  await other.close();
  await tab.send("Page.bringToFront"); // app chỉ mở lại dữ liệu khi trang đang hiện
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
  await tab.js(`location.hash = "#/dictionary"`);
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
  await tab.js(`location.hash = "#/dictionary"`);
  await tab.renew("location.reload()");
  const seedPath = await tab.js(`return (await window.__sql("PRAGMA database_list")).find((d) => d.name === "seed").file`);
  const health = await tab.js(`return (await window.__sql("PRAGMA seed.quick_check"))[0].quick_check`);
  check("lần mở sau dùng từ điển mới, không hỏng", seedPath.includes(newVersion) && health === "ok" && seedHits === 2, `${seedPath} ${health}`);

  await tab.js(`location.hash = "#/dictionary"`);
  await tab.renew("location.reload()"); // nạp lại worker gốc và service worker
  await tab.js("await navigator.serviceWorker.ready");

  // Lên bản mới khi app đang mở: trang cũ vẫn tải được phần của nó, đóng rồi mở lại mới sang bản mới.
  const cached = `(await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat().filter((u) => u.includes("/sdk-")).map((u) => u.split("/").pop()).join()`;
  deployed = true;
  await tab.until(`(await (await navigator.serviceWorker.ready).update(), (${cached}).includes("${NEW_SDK}")) && !(await navigator.serviceWorker.ready).installing`);
  await sleep(500);
  const lazy = await tab.js(`return import("${APP}assets/${SDK}").then(() => "ok", (e) => e.message)`);
  check("có bản mới khi app đang mở: trang cũ vẫn chạy đủ", lazy === "ok", lazy);
  await tab.close();
  await sleep(1500); // mở lại trong vài ms thì đôi khi trình duyệt để bản mới chờ thêm một lần mở nữa
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  tab = await openTab();
  await tab.go(DICT);
  await tab.until(`(${cached}) === "${NEW_SDK}"`);
  check("mở lại app thì sang bản mới", true);
  await sleep(500); // chờ trang tự nạp lại bằng bản mới
  await tab.until(LIST);
  check("offline: tìm", (await tab.search("食べる")).n > 0);
  await openWord(tab);
  await tab.until(UNSAVE);
  check("offline: từ đã lưu còn nguyên", true);

  // Gõ xong đóng trang ngay vẫn giữ ghi chú; xoá hết chữ thì ô nhập vẫn còn.
  const NOTE = `document.querySelector('textarea[aria-label="Ghi chú"]')`;
  const type = (v) => tab.js(`const t = ${NOTE}; t.value = "${v}"; t.dispatchEvent(new Event("input", { bubbles: true }))`);
  await tab.js(`document.querySelector(".add").click()`);
  await tab.until(NOTE);
  await type("nhớ kỹ");
  await tab.js("window.__old = 1; location.reload()").catch(() => {});
  await tab.until(`!window.__old && ${NOTE}?.value === "nhớ kỹ"`);
  check("ghi chú còn sau khi tải lại ngay", true);
  await type("");
  await tab.until(`(await window.__sql("SELECT count(*) n FROM notes"))[0].n === 0`);
  check("xoá trắng ghi chú không mất ô nhập", await tab.js(`return !!${NOTE}`));

  // Máy cảm ứng: đang gõ thì ẩn thanh tab (bàn phím đẩy nó lên), gõ xong hiện lại. Kiểu iOS: nút quay lại thẳng lề nội dung.
  await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await tab.go(`${APP}?ionic:mode=ios#/dictionary/word/1358280`);
  await tab.until(`document.documentElement.classList.contains("ios") && document.querySelector(".add")`);
  const tabBar = () => tab.js(`return document.querySelector("ion-tab-bar").offsetHeight`);
  const shown = await tabBar();
  await tab.js(`document.querySelector(".add").click()`);
  await tab.until(`document.activeElement === ${NOTE}`);
  const typing = await tabBar();
  await tab.js("document.activeElement.blur()");
  check("đang gõ thì ẩn thanh tab", shown > 0 && typing === 0 && (await tabBar()) === shown, `${shown} → ${typing} px`);
  const left = await tab.js(`return document.querySelector("ion-back-button").shadowRoot.querySelector("ion-icon").getBoundingClientRect().left`);
  check("nút quay lại không sát viền", left >= 8 && left <= 16, `${left} px`);

  await tab.js(`window.__failDb = true; location.hash = "#/dictionary/word/1000000"`);
  await tab.until(`document.body.innerText.includes("Không đọc được dữ liệu")`);
  check("đọc lỗi không báo nhầm là thiếu từ", !(await tab.js(`return document.body.innerText.includes("Không tìm thấy từ.")`)));
  await tab.js(`location.hash = "#/review/session/1"`);
  await tab.until(`location.hash.includes("session") && !${text("Đang tải…")} && document.querySelector(".bar") && ${text("Không đọc được dữ liệu")}`);
  check("bộ thẻ đọc lỗi thì báo lỗi", true);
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
