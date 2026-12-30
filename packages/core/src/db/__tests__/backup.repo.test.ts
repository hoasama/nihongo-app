// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { exportUserData, importUserData, parseBackup, resetAllProgress } from "../backup.repo";
import { getForecast, getTodayByType } from "../progress.repo";
import { ensurePresetDecks, getDeckCounts, getDueCards, getNewCards, listDecks, recordReview } from "../srs.repo";
import { addBookmark, getSetting, saveNote, setSetting } from "../user.repo";
import { makeTestDb, type TestDb } from "./makeTestDb";

let t: TestDb;
let deck: number;
const dump = () => ["bookmarks", "notes", "decks", "cards", "reviews"].map((x) => t.raw.prepare(`SELECT * FROM ${x}`).all());

beforeEach(async () => {
  t = makeTestDb();
  t.raw.exec(`INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common) VALUES
    (1,'食べる','たべる','taberu','N5',1), (2,'飲む','のむ','nomu','N5',1), (3,'見る','みる','miru','N5',1)`);
  await ensurePresetDecks(t.q);
  deck = (await listDecks(t.q, "vocab")).find((d) => d.level === "N5")!.id;
});
/** Học cả 3 từ từ hôm trước, 6 thẻ cùng đến hạn. */
async function learnAll() {
  for (const c of await getNewCards(t.q, deck, 3)) await recordReview(t.q, c, "good");
  t.raw.exec("UPDATE cards SET created_at = '2020-01-01', due = '2020-01-01'; DELETE FROM reviews");
}

describe("sao lưu", () => {
  it("khôi phục đúng dữ liệu cũ, giữ phiên bản từ điển của máy", async () => {
    await learnAll();
    await recordReview(t.q, (await getDueCards(t.q, deck, 1))[0], "good");
    await addBookmark(t.q, "word", 1);
    await saveNote(t.q, "word", 1, 'ghi "chú"\n食');
    await setSetting(t.q, "ttsRate", "0.75");
    await setSetting(t.q, "seedVersion", "cũ");
    const before = dump();
    const file = await exportUserData(t.q);
    await resetAllProgress(t.q);
    expect(t.raw.prepare("SELECT (SELECT COUNT(*) FROM cards) + (SELECT COUNT(*) FROM reviews) + (SELECT COUNT(*) FROM bookmarks) AS n").get()).toEqual({ n: 0 });
    await setSetting(t.q, "seedVersion", "mới");
    await setSetting(t.q, "ttsRate", "1");
    await importUserData(t.q, parseBackup(file));
    expect(dump()).toEqual(before);
    expect([await getSetting(t.q, "ttsRate"), await getSetting(t.q, "seedVersion")]).toEqual(["0.75", "mới"]);
  });

  it("file lạ thì từ chối, file hỏng thì giữ nguyên dữ liệu đang có", async () => {
    for (const bad of ["", "null", "{}", '{"app":"nihongo","version":1,"tables":{}}']) expect(() => parseBackup(bad)).toThrow("không phải bản sao lưu");
    await learnAll();
    const before = dump();
    const tables = parseBackup(await exportUserData(t.q));
    await expect(importUserData(t.q, { ...tables, cards: [{ id: 1 }] })).rejects.toThrow();
    expect(dump()).toEqual(before);
  });
});

describe("cài đặt ôn tập", () => {
  it("giới hạn thẻ ôn: phần dư sang ngày mai, thẻ vừa quên không tính hai lần", async () => {
    await learnAll();
    const state = async () => [(await getDeckCounts(t.q, deck, 0)).due, (await getDueCards(t.q, null, 99)).length, (await getTodayByType(t.q))[0].due, ...(await getForecast(t.q)).slice(0, 2)];
    expect(await state()).toEqual([6, 6, 6, 6, 0]);
    await setSetting(t.q, "srsReviewLimit", "2");
    expect(await state()).toEqual([2, 2, 2, 2, 4]);
    const [a, b] = await getDueCards(t.q, null, 99);
    const again = await recordReview(t.q, a, "again");
    expect((await state())[0]).toBe(2);
    await recordReview(t.q, b, "easy");
    expect((await state())[0]).toBe(1);
    await recordReview(t.q, again, "easy");
    expect((await state())[0]).toBe(0);
  });

  it("giới hạn thẻ ôn: quên thẻ cũ không kéo thêm thẻ khác, quên thẻ mới học không chiếm suất", async () => {
    await learnAll();
    t.raw.exec("DELETE FROM cards WHERE item_id = 3");
    await setSetting(t.q, "srsReviewLimit", "2");
    const ids = async () => (await getDueCards(t.q, null, 99)).map((c) => c.id).sort();
    const first = await ids();
    expect(first).toHaveLength(2);
    for (const id of [...first, ...first]) {
      await recordReview(t.q, (await getDueCards(t.q, null, 99)).find((c) => c.id === id)!, "again");
      expect(await ids()).toEqual(first);
    }
    t.raw.exec("DELETE FROM reviews");
    await recordReview(t.q, (await getNewCards(t.q, deck, 1))[0], "again");
    expect(await ids()).toHaveLength(3);
  });

  it("một chiều: thẻ mới và thẻ đến hạn chỉ còn chiều đó, bật lại thì đủ hai chiều", async () => {
    await setSetting(t.q, "srsWordDirection", "recognition");
    expect((await getNewCards(t.q, deck, 3)).map((c) => c.direction)).toEqual(Array(3).fill("recognition"));
    await setSetting(t.q, "srsWordDirection", "both");
    await learnAll();
    await setSetting(t.q, "srsWordDirection", "production");
    expect(new Set((await getDueCards(t.q, null, 99)).map((c) => c.direction))).toEqual(new Set(["production"]));
    await setSetting(t.q, "srsWordDirection", "both");
    expect(await getDueCards(t.q, null, 99)).toHaveLength(6);
  });
});
