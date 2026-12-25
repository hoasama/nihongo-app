// @vitest-environment node
import { describe, expect, it } from "vitest";
import { blankSegs, toFurigana, furiganaToPlain, highlightSegs, parseFurigana } from "../furigana";

it("parseFurigana tách chữ Hán kèm cách đọc, giữ nguyên phần còn lại", () => {
  expect(parseFurigana("もう{会|あ}った{人|ひと}")).toEqual([
    { base: "もう" },
    { base: "会", rt: "あ" },
    { base: "った" },
    { base: "人", rt: "ひと" },
  ]);
  expect(parseFurigana("かな{x}|")).toEqual([{ base: "かな{x}|" }]);
  expect(parseFurigana("")).toEqual([]);
  expect(furiganaToPlain("もう{会|あ}った{人|ひと}")).toBe("もう会った人");
});

it("highlightSegs tô phần của mẫu ngữ pháp, không tô trợ từ nằm giữa từ khác", () => {
  const hl = (t: string, parts: string[]) =>
    highlightSegs(parseFurigana(t), parts).filter((s) => s.hl).map((s) => s.base);
  expect(hl("はなは {花|はな}です。", ["は", "です"])).toEqual(["は", "です"]);
  expect(hl("{顔|かお}を{洗|あら}う", ["顔"])).toEqual(["顔"]); // quy tắc trợ từ chỉ dành cho hiragana
  expect(hl("この{場合|ばあい}は", ["場合"])).toEqual(["場合"]);
  expect(hl("{寝|ね}る{前|まえ}に", ["前に"])).toEqual(["前", "に"]);
  // Không đổi chữ và cách đọc
  const segs = highlightSegs(parseFurigana("{田中|たなか}さんは {先生|せんせい}です。"), ["は", "です"]);
  expect(segs.map((s) => s.base).join("")).toBe("田中さんは 先生です。");
  expect(segs.map((s) => s.rt).filter(Boolean)).toEqual(["たなか", "せんせい"]);
});

describe("toFurigana", () => {
  it.each([
    ["開けません", "あけません", "{開|あ}けません"],
    ["来ない", "こない", "{来|こ}ない"],
    ["取り替えて", "とりかえて", "{取|と}り{替|か}えて"],
    ["食べ物", "たべもの", "{食|た}べ{物|もの}"],
    ["します", "します", "します"],
    ["食べる", "くう", "{食べる|くう}"], // cách đọc không khớp
  ])("%s + %s", (w, k, out) => expect(toFurigana(w, k)).toBe(out));
});

it("blankSegs gộp các đoạn liền nhau thành một chỗ trống", () => {
  expect(blankSegs([{ base: "に" }, { base: "行", rt: "い", hl: true }, { base: "きます", hl: true }, { base: "。" }])).toEqual([
    { base: "に" }, { base: "＿＿＿", hl: true }, { base: "。" },
  ]);
});
