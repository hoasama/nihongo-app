import { describe, expect, it } from "vitest";
import type { GrammarDetail } from "../../shared/types";
import { makeQuestion } from "../quiz";

const g = (id: number, title: string, meaning_vi: string, examples: GrammarDetail["examples"] = []): GrammarDetail =>
  ({ id, title, jlpt_level: "N5", structure: null, meaning_vi, explanation_vi: null, examples });
const MO = g(5, "〜も", "cũng ~", [{ jp: "田中さんも 先生です。", furigana: "{田中|たなか}さんも {先生|せんせい}です。", vi: "Anh Tanaka cũng là giáo viên." }]);
const LEVEL = [MO, g(1, "〜は〜です", "N1 là N2"), g(2, "〜が", "chủ ngữ"), g(3, "〜を", "tân ngữ"), g(4, "〜も / 〜でも", "cũng, dù"), g(6, "〜てください", "xin hãy"), g(7, "〜に", "vào lúc")];
const times = (n: number, f: () => void) => Array.from({ length: n }, f); // có phần ngẫu nhiên nên thử nhiều lần

describe("makeQuestion", () => {
  it("che đúng phần của mẫu; 4 lựa chọn khác nhau, có đáp án, không có mẫu trùng nghĩa", () => {
    times(30, () => {
      const q = makeQuestion(MO, LEVEL);
      expect(q).toMatchObject({ kind: "cloze", answer: "も", vi: "Anh Tanaka cũng là giáo viên." });
      expect(q.segs.filter((s) => s.hl)).toEqual([{ base: "も", hl: true }]);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain("も");
      expect(q.options).not.toContain("でも");
    });
  });

  it("は và が thay nhau được nên không cùng nằm trong một câu", () => {
    const wa = g(1, "〜は", "chủ đề", [{ jp: "わたしは 学生です。", vi: "Tôi là học sinh." }]);
    times(30, () => expect(makeQuestion(wa, LEVEL).options).not.toContain("が"));
  });

  it("câu không che được thì hỏi mẫu; không có ví dụ thì hỏi bằng nghĩa", () => {
    const ageru = g(17, "〜てあげる", "làm giúp ai", [{ jp: "手伝ってあげました。", vi: "Tôi đã giúp." }]);
    const q = makeQuestion(ageru, LEVEL);
    expect(q).toMatchObject({ kind: "pattern", answer: "〜てあげる", vi: "Tôi đã giúp." });
    expect(q.segs.some((s) => s.hl)).toBe(false);
    expect(q.options).toContain("〜てあげる");
    expect(makeQuestion({ ...ageru, examples: [] }, LEVEL)).toMatchObject({ kind: "meaning", segs: [], vi: "làm giúp ai" });
  });
});
