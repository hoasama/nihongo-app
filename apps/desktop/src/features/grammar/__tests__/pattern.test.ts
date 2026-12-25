import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ADJ_INFO, VERB_INFO } from "@nihongo/core/conjugation/formInfo";
import { CONJUGABLE, formsOf, highlightsOf, parseStructure, splitExplanation } from "@nihongo/core/grammar/pattern";

// [chỗ điền] phần cố định (ghi chú)
const show = (s: string) =>
  parseStructure(s)
    .map((t) => (t.kind === "slot" ? `[${t.text}]` : t.kind === "note" ? `<${t.text}>` : t.text))
    .join(" ");

it("parseStructure tách chỗ điền và phần tiếng Nhật cố định", () => {
  expect(show("N1 は N2 です")).toBe("[N1] は [N2] です");
  expect(show("V(ます-bỏ ます) ＋ たいです")).toBe("[V(ます-bỏ ます)] たいです");
  expect(show("V-thể thường / Adj-な + な / N + の + とき")).toBe("[V-thể thường] </> [Adj-な] な </> [N] の とき");
  expect(show("Adj-い (bỏ い) + くない / かった")).toBe("[Adj-い (bỏ い)] くない </> かった");
  expect(show("N + (の) + いかんで")).toBe("[N] <(の)> いかんで");
  expect(show("câu1 が、câu2")).toBe("[câu1] が <、> [câu2]");
  expect(show("V-ない (gốc) + られる (Nhóm 2)")).toBe("[V-ない (gốc)] られる <(Nhóm 2)>");
});

it("splitExplanation tách từng ý, không cắt giữa ý", () => {
  expect(splitExplanation("「は」 đánh dấu chủ đề; 「です」 đứng cuối. Thể phủ định: 「〜じゃありません」.")).toEqual([
    "「は」 đánh dấu chủ đề",
    "「です」 đứng cuối.",
    "Thể phủ định: 「〜じゃありません」.",
  ]);
  expect(splitExplanation("Chủ yếu là xấu; tốt thì khác.")).toHaveLength(1);
  expect(splitExplanation("Nói X là... nhất. Còn có dạng 「〜くらい」.")).toEqual(["Nói X là... nhất.", "Còn có dạng 「〜くらい」."]);
  expect(splitExplanation("")).toEqual([]);
});

it("formsOf chia đúng mẫu, mẫu không chia thì rỗng", () => {
  const forms = (t: string) => formsOf(t).map((f) => f.example);
  expect(forms("〜は〜です")).toEqual(["学生です", "学生じゃありません", "学生でした", "学生じゃありませんでした"]);
  expect(forms("〜ます / 〜ません")).toEqual(["食べます", "食べません", "食べました", "食べませんでした"]);
  expect(forms("〜たいです")).toEqual(["食べたいです", "食べたくないです", "食べたかったです", "食べたくなかったです"]);
  expect(forms("〜ている")).toEqual(["食べている", "食べていない", "食べていた", "食べていなかった"]);
  expect(forms("〜がある / 〜がいる")).toEqual(["本がある", "本がない", "本があった", "本がなかった"]);
  expect(forms("〜から〜まで")).toEqual([]);
});

it("highlightsOf bỏ ghi chú trong ngoặc", () => {
  expect(highlightsOf("〜で (nơi chốn / phương tiện)")).toEqual(["で"]);
  expect(highlightsOf("〜から〜まで")).toEqual(["から", "まで"]);
  expect(highlightsOf("〜ている")).toEqual(expect.arrayContaining(["ている", "ています", "ていません"]));
  expect(highlightsOf("〜ない")).toEqual(["ない"]);
});

it("mọi tên mẫu ngữ pháp viết trong code đều có trong nội dung", () => {
  const dir = "scripts/build-seed/content/";
  const titles = readdirSync(dir)
    .filter((f) => /^grammar-.*\.json$/.test(f))
    .flatMap((f) => (JSON.parse(readFileSync(dir + f, "utf8")) as { title: string }[]).map((g) => g.title));
  const used = [
    ...Object.keys(CONJUGABLE),
    ...[...Object.values(VERB_INFO), ...Object.values(ADJ_INFO)].flatMap((i) => i.grammar),
  ];
  expect(used.filter((t) => !titles.includes(t))).toEqual([]);
});
