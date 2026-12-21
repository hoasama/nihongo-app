// @vitest-environment node
import { expect, it } from "vitest";
import { parseFurigana } from "../furigana";

it("parseFurigana tách chữ Hán kèm cách đọc, giữ nguyên phần còn lại", () => {
  expect(parseFurigana("もう{会|あ}った{人|ひと}")).toEqual([
    { base: "もう" },
    { base: "会", rt: "あ" },
    { base: "った" },
    { base: "人", rt: "ひと" },
  ]);
  expect(parseFurigana("かな{x}|")).toEqual([{ base: "かな{x}|" }]);
  expect(parseFurigana("")).toEqual([]);
});
