// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { makeTestDb, type TestDb } from "./makeTestDb";
import { getActivity, getForecast, getLevelProgress, getTodayByType, listWeakItems, resetProgress } from "../progress.repo";
import { ensurePresetDecks, getCardContent, getDeckCounts, getDueCards, getNewCards, listActiveLevels, listDecks, listGrammarCards, listUpcoming, recordReview, removeGrammar, startGrammar } from "../srs.repo";

let t: TestDb;
beforeEach(async () => {
  t = makeTestDb();
  t.raw.exec(`INSERT INTO grammar (id, title, jlpt_level, meaning_vi, examples_json) VALUES
    (5, '〜も', 'N5', 'cũng ~', '[{"jp":"わたしも 学生です。","vi":"Tôi cũng là học sinh."},{"jp":"はい。","vi":"Vâng."}]'),
    (6, '〜を', 'N5', 'tân ngữ', '[]'),
    (24, '〜ておく', 'N4', 'làm trước', '[{"jp":"予約しておきます。","vi":"Tôi đặt trước."}]')`);
  await ensurePresetDecks(t.q);
});
const n5 = async () => (await listDecks(t.q, "grammar")).find((d) => d.level === "N5")!.id;

describe("ôn ngữ pháp", () => {
  it("đánh dấu đã học: một thẻ ở đúng cấp, bấm lại không thêm; không tự thêm mẫu mới", async () => {
    await startGrammar(t.q, 5);
    await startGrammar(t.q, 5);
    expect(await getDeckCounts(t.q, await n5(), 10)).toEqual({ due: 1, newRemaining: 0 });
    expect(await listGrammarCards(t.q)).toMatchObject([{ item_id: 5 }]);
  });

  it("thẻ lấy câu che được; không có thì vẫn có câu ví dụ", async () => {
    await startGrammar(t.q, 5);
    const [card] = await getDueCards(t.q, await n5(), 10);
    for (let i = 0; i < 10; i++)
      expect(await getCardContent(t.q, card)).toMatchObject({ japanese: "〜も", meaning: "cũng ~", exampleJp: "わたしも 学生です。" });
    expect(await getCardContent(t.q, { ...card, item_id: 24 })).toMatchObject({ exampleVi: "Tôi đặt trước.", level: "N4" });
    expect(await getCardContent(t.q, { ...card, item_id: 6 })).toMatchObject({ meaning: "tân ngữ", exampleJp: null });
  });

  it("thẻ của hôm nay ôn được từ đầu ngày, thẻ ngày mai chưa tới; thẻ vừa quên vẫn là cần ôn", async () => {
    await startGrammar(t.q, 5);
    const due = async (days: number, hours: number) => {
      t.raw.prepare("UPDATE cards SET interval_days = ?, due = ?").run(days, new Date(new Date().setHours(hours, 0, 0, -1)).toISOString());
      return [(await getDeckCounts(t.q, await n5(), 0)).due, (await getDueCards(t.q, await n5(), 10)).length];
    };
    expect(await due(2, 24)).toEqual([1, 1]);
    expect(await due(2, 25)).toEqual([0, 0]);
    await due(2, 24);
    await recordReview(t.q, (await getDueCards(t.q, await n5(), 1))[0], "again"); // rồi thoát giữa chừng
    expect([(await getDeckCounts(t.q, null, 0)).due, (await getForecast(t.q))[0]]).toEqual([1, 1]);
  });

  it("đếm thẻ hôm nay theo loại: ôn hết thì còn 0 và ghi là đã ôn, loại chưa học thì không có", async () => {
    expect(await getTodayByType(t.q)).toEqual([]);
    await startGrammar(t.q, 5);
    await startGrammar(t.q, 6);
    expect(await getTodayByType(t.q)).toEqual([{ type: "grammar", due: 2, reviewed: 0 }]);
    for (const c of await getDueCards(t.q, await n5(), 10)) await recordReview(t.q, c, "good");
    expect(await getTodayByType(t.q)).toEqual([{ type: "grammar", due: 0, reviewed: 1 }]);
  });

  it("ôn riêng một loại: gộp mọi cấp, không lẫn loại khác", async () => {
    await startGrammar(t.q, 5);
    await startGrammar(t.q, 24);
    expect((await getDueCards(t.q, "grammar", 10)).map((c) => c.item_id).sort()).toEqual([24, 5].sort());
    expect(await getDeckCounts(t.q, "grammar", 10)).toEqual({ due: 2, newRemaining: 0 });
    expect(await getDueCards(t.q, "word", 10)).toEqual([]);
  });

  it("bỏ đánh dấu chỉ xoá thẻ của mẫu đó, chuỗi ngày và số đã học giữ nguyên", async () => {
    await startGrammar(t.q, 5);
    await startGrammar(t.q, 6);
    for (const c of await getDueCards(t.q, await n5(), 10)) await recordReview(t.q, c, "good");
    const { streak, reviewedToday } = await getActivity(t.q);
    await removeGrammar(t.q, 5);
    expect(await listGrammarCards(t.q)).toMatchObject([{ item_id: 6 }]);
    expect([streak, reviewedToday]).toEqual([1, 2]);
    expect(await getActivity(t.q)).toMatchObject({ streak, reviewedToday });
  });
});

describe("tiến độ", () => {
  const card = (deck: number, item: number, dir: string, days: number, due = "now", lapses = 0) =>
    t.raw.exec(`INSERT INTO cards (deck_id, item_type, item_id, direction, interval_days, lapses, due)
      VALUES (${deck}, 'word', ${item}, '${dir}', ${days}, ${lapses}, strftime('%Y-%m-%dT%H:%M:%fZ', '${due}'))`);
  const review = (when: string) =>
    t.raw.exec(`INSERT INTO reviews (card_id, rating, interval_after, reviewed_at) VALUES (1, 'good', 1, datetime('now', '${when}'))`);

  beforeEach(() => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, jlpt_level) VALUES (1,'食べる','たべる','N5'),(2,'飲む','のむ','N5'),(3,'見る','みる','N5')`);
  });

  it("đã thuộc khi cả hai chiều đủ 21 ngày; từ ở hai bộ thẻ chỉ đếm một lần", async () => {
    const [deck] = await listDecks(t.q, "vocab");
    const saved = (await listDecks(t.q, "vocab")).at(-1)!;
    card(deck.id, 1, "recognition", 30);
    card(deck.id, 1, "production", 21);
    card(saved.id, 1, "recognition", 0);
    card(saved.id, 1, "production", 0);
    card(deck.id, 2, "recognition", 60);
    card(deck.id, 2, "production", 3);
    const [word, , grammar] = await getLevelProgress(t.q, "N5");
    expect(word).toEqual({ type: "word", total: 3, started: 2, known: 1 });
    expect(grammar).toEqual({ type: "grammar", total: 2, started: 0, known: 0 });
  });

  it("học lại từ đầu: chỉ xoá đúng mảng và cấp đã chọn, kể cả thẻ ở bộ đã lưu; lượt ôn, mục đã lưu và ghi chú còn nguyên", async () => {
    t.raw.exec(`INSERT INTO words (id, headword, reading_kana, jlpt_level) VALUES (4,'届く','とどく','N4');
      INSERT INTO kanji (id, literal, jlpt_level) VALUES (1,'食','N5');
      INSERT INTO bookmarks (item_type, item_id) VALUES ('word', 1);
      INSERT INTO notes (item_type, item_id, body) VALUES ('word', 1, 'ghi chú')`);
    const vocab = await listDecks(t.q, "vocab");
    card(vocab[0].id, 1, "recognition", 30);
    card(vocab.at(-1)!.id, 1, "recognition", 30);
    card(vocab[1].id, 4, "recognition", 30);
    // cùng id 1 với từ 食べる: không được xoá nhầm
    t.raw.exec("INSERT INTO cards (deck_id, item_type, item_id, direction, due) VALUES (7, 'kanji', 1, 'recognition', '2020-01-01')");
    await startGrammar(t.q, 5);
    t.raw.exec("INSERT INTO reviews (card_id, rating, interval_after) SELECT id, 'good', 1 FROM cards");

    await resetProgress(t.q, "N5", ["word", "grammar"]);
    const left = "SELECT item_type, item_id FROM cards ORDER BY id";
    expect(t.raw.prepare(left).all()).toEqual([{ item_type: "word", item_id: 4 }, { item_type: "kanji", item_id: 1 }]);
    expect(t.raw.prepare("SELECT (SELECT COUNT(*) FROM cards) c, (SELECT COUNT(*) FROM reviews) r, (SELECT COUNT(*) FROM bookmarks) b, (SELECT COUNT(*) FROM notes) n").get()).toEqual({ c: 2, r: 5, b: 1, n: 1 });
  });

  it("chuỗi ngày: đứt quãng thì tính lại, hôm nay chưa ôn vẫn giữ chuỗi", async () => {
    expect(await getActivity(t.q)).toEqual({ reviewedToday: 0, streak: 0, best: 0, week: Array(7).fill(false), reviewedWeek: 0, newWeek: 0 });
    card(1, 1, "recognition", 1);
    review("-4 days");
    expect((await getActivity(t.q)).streak).toBe(0);
    review("-2 days");
    review("-1 days");
    expect(await getActivity(t.q)).toMatchObject({ reviewedToday: 0, streak: 2 });
    review("+0 days");
    review("+0 days");
    expect(await getActivity(t.q)).toMatchObject({ reviewedToday: 1, streak: 3, best: 3, week: [false, false, true, false, true, true, true] });
    for (const d of [10, 11, 12, 13]) review(`-${d} days`);
    expect(await getActivity(t.q)).toMatchObject({ streak: 3, best: 4 });
  });

  it("7 ngày qua: không đếm lượt cũ hơn, từ cũ mới lưu thêm không phải mục mới", async () => {
    const decks = await listDecks(t.q, "vocab");
    card(decks[0].id, 1, "recognition", 1);
    t.raw.exec("UPDATE cards SET created_at = datetime('now', '-30 days')");
    review("-7 days");
    expect(await getActivity(t.q)).toMatchObject({ reviewedWeek: 0, newWeek: 0 });
    review("-6 days");
    card(decks.at(-1)!.id, 1, "recognition", 1);
    card(decks[0].id, 2, "recognition", 1);
    card(decks[0].id, 2, "production", 1);
    expect(await getActivity(t.q)).toMatchObject({ reviewedWeek: 1, newWeek: 1 });
  });

  it("cấp đang học và mục sắp tới của từng cấp, đúng thứ tự sẽ học", async () => {
    expect(await listActiveLevels(t.q)).toEqual([]);
    const [vocab] = await listDecks(t.q, "vocab");
    const [grammar] = await listDecks(t.q, "grammar");
    const saved = (await listDecks(t.q, "vocab")).at(-1)!;
    t.raw.exec("UPDATE words SET is_common = 1, freq_rank = 4 - id");
    card(saved.id, 3, "recognition", 1);
    expect(await listActiveLevels(t.q)).toEqual([]); // từ đã lưu không thuộc cấp nào
    expect((await listUpcoming(t.q, vocab, 2)).map((x) => x.label)).toEqual(["見る", "飲む"]);
    await recordReview(t.q, (await getNewCards(t.q, vocab.id, 1))[0], "good");
    expect((await listUpcoming(t.q, vocab, 3)).map((x) => x.label)).toEqual(["飲む", "食べる"]);
    await startGrammar(t.q, 24);
    expect(await listActiveLevels(t.q)).toEqual(["N4", "N5"]); // vừa học N4
    await startGrammar(t.q, 5);
    expect(await listActiveLevels(t.q)).toEqual(["N5", "N4"]);
    expect(await listUpcoming(t.q, grammar, 1)).toEqual([{ id: 6, label: "〜を", lesson: 2 }]);
    await startGrammar(t.q, 6);
    expect(await listUpcoming(t.q, grammar, 1)).toEqual([]);
  });

  it("dự báo gộp thẻ quá hạn vào hôm nay, bỏ thẻ đã bỏ lưu", async () => {
    const decks = await listDecks(t.q, "vocab");
    card(decks[0].id, 1, "recognition", 1, "2020-01-01");
    card(decks[0].id, 1, "production", 1);
    t.raw.exec(`INSERT INTO cards (deck_id, item_type, item_id, direction, due) VALUES
      (${decks[0].id}, 'word', 2, 'recognition', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+2 days')),
      (${decks[0].id}, 'word', 2, 'production', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'))`);
    card(decks.at(-1)!.id, 3, "recognition", 1);
    expect(await getForecast(t.q)).toEqual([2, 0, 1, 0, 0, 0, 0]);
  });

  it("mục hay quên: cộng các chiều, bỏ mục không còn trong từ điển", async () => {
    card(1, 1, "recognition", 1, "now", 2);
    card(1, 1, "production", 1, "now", 1);
    card(1, 2, "recognition", 1, "now", 1);
    card(1, 99, "recognition", 1, "now", 9);
    card(1, 3, "recognition", 60, "now", 5); // đã thuộc
    expect(await listWeakItems(t.q)).toEqual([{ item_type: "word", item_id: 1, lapses: 3, label: "食べる", meaning: null }]);
  });
});
