// @vitest-environment node
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { GrammarSummary } from "../../shared/types";
import { searchGrammar } from "../search";

const all = ["n5", "n5-openjlpt", "n4", "n3", "n2", "n1"].flatMap(
  (l) => JSON.parse(readFileSync(new URL(`../../../../../scripts/build-seed/content/grammar-${l}.json`, import.meta.url), "utf8")) as GrammarSummary[],
);
const find = (q: string) => searchGrammar(all, q).map((g) => g.title);

it("romaji ra mẫu viết bằng kana, kể cả khi đang gõ dở", () => {
  for (const q of ["kudasai", "KUDASAI", "tekudas", "ください", "クダサイ"]) expect(find(q)).toContain("〜てください");
  expect(find("teoku")).toEqual(["〜ておく"]);
});

it("bỏ qua dấu ~ và khoảng trắng", () => {
  for (const q of ["〜てください", "~てください", "～て ください", "~tekudasai"]) expect(find(q)[0]).toBe("〜てください");
});

it("không dấu vẫn ra, khớp đúng dấu xếp trước; đã gõ dấu thì phải đúng dấu", () => {
  expect(find("xin hay")).toContain("〜てください");
  expect(find("da lam")).toContain("〜ました / 〜ませんでした");
  expect(find("muon")).toEqual(expect.arrayContaining(find("muốn")));
  const mini = ["đi muộn", "mượn", "muon", "muốn"].map((meaning_vi, id) => ({ id, title: "x", jlpt_level: "N5", structure: null, meaning_vi }));
  expect(searchGrammar(mini, "muốn").map((g) => g.id)).toEqual([3]);
  expect(searchGrammar(mini, "muon").map((g) => g.id)).toEqual([2, 0, 1, 3]);
});

it("chữ không có thì không ra bừa", () => {
  expect(find("hay qqq")).toEqual([]);
  expect(find("zzz")).toEqual([]);
});
