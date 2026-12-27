// @vitest-environment node
import { describe, it, expect } from "vitest";
import { assignViMeanings, parseHomonyms, parseKanjiVi, parseSentencesVi, parseViMeanings, viKey } from "../src/parseViMeanings";

describe("parseKanjiVi", () => {
  it("cột Hán-Việt: trống = giữ, '-' = xoá, có giá trị = thay", () => {
    const m = parseKanjiVi("# c\n学|học\n戦|chiến tranh|Chiến\n畑|ruộng|-\nlỗi\n");
    expect(m.get("学")).toEqual({ meaning: "học" });
    expect(m.get("戦")).toEqual({ meaning: "chiến tranh", hanViet: "Chiến" });
    expect(m.get("畑")).toEqual({ meaning: "ruộng", hanViet: null });
    expect(m.size).toBe(3);
  });
});
import type { WordRecord } from "../src/parseJmdict";

const w = (headword: string, reading_kana: string, is_common = false, freq_rank: number | null = null, usually_kana = false): WordRecord =>
  ({ headword, reading_kana, senses: [], is_common, freq_rank, usually_kana, common_kanji: false });

it("parseSentencesVi: khoá là câu Nhật; dòng thiếu cột hoặc trùng thì báo lỗi", () => {
  expect([...parseSentencesVi("# c\n猫がいる。|Có con mèo.\n")]).toEqual([["猫がいる。", "Có con mèo."]]);
  expect(() => parseSentencesVi("猫がいる。")).toThrow();
  expect(() => parseSentencesVi("a|b\na|c")).toThrow();
});

describe("assignViMeanings", () => {
  it("khớp đúng trước, rồi dự phòng: khác cách đọc, bỏ する, từ kana ghi bằng kanji", () => {
    const words = [w("食べる", "たべる"), w("四", "し"), w("勉強", "べんきょう"), w("射る", "いる"), w("居る", "いる", true, 1)];
    const vi = new Map([
      [viKey("食べる", "たべる"), "ăn"],
      [viKey("四", "よん"), "bốn"],
      [viKey("勉強する", "べんきょうする"), "học"],
      [viKey("いる", "いる"), "có, ở"],
      [viKey("無", "む"), "x"],
    ]);
    const { byIdx, missed } = assignViMeanings(words, vi);
    expect([...byIdx].sort()).toEqual([[0, "ăn"], [1, "bốn"], [2, "học"], [4, "có, ở"]]);
    expect(missed).toEqual([viKey("無", "む")]);
  });

  it("từ kana: chọn entry &uk; trước entry thông dụng hơn", () => {
    const words = [w("擦る", "する", true, 36), w("為る", "する", true, 50, true)];
    const { byIdx } = assignViMeanings(words, new Map([[viKey("する", "する"), "làm"]]));
    expect([...byIdx]).toEqual([[1, "làm"]]);
  });

  it("mục trùng kanji+kana: chỉ mục thông dụng nhất, hoặc các mục được chỉ định, nhận nghĩa", () => {
    const words = [w("バス", "バス"), w("バス", "バス", true, 50), w("コート", "コート", true, 50), w("コート", "コート"), w("コート", "コート", true, 1)]
      .map((x, i) => ({ ...x, ent_seq: i }));
    const vi = new Map([[viKey("バス", "バス"), "xe buýt"], [viKey("コート", "コート"), "áo khoác dài"]]);
    const { byIdx, others } = assignViMeanings(words, vi, parseHomonyms("# c\n2|コート|\n3|コート|sân\n"));
    expect([...byIdx]).toEqual([[1, "xe buýt"], [2, "áo khoác dài"], [3, "sân"]]);
    expect([...others]).toEqual([0, 4]);
  });
});

it("assignViMeanings: từ đổi sang kana lấy nghĩa theo chữ Hán gốc; mục có cấp thắng mục thông dụng hơn", () => {
  const words = [w("こと", "こと"), w("こと", "こと", true, 1), w("そう", "そう", true, 1), w("そう", "そう")].map((x, i) => ({ ...x, ent_seq: i }));
  const vi = new Map([[viKey("こと", "こと"), "trợ từ"], [viKey("事", "こと"), "việc"], [viKey("そう", "そう"), "như thế"]]);
  const { byIdx } = assignViMeanings(words, vi, new Map(), new Map([[0, "N4"], [3, "N4"]]), new Map([[0, "事"]]));
  expect([...byIdx]).toEqual([[0, "việc"], [3, "như thế"]]);
});

describe("parseViMeanings", () => {
  it("đọc cả định dạng 5 cột (curated) và 3 cột (auto), bỏ chú thích", () => {
    const curated = "# level|kanji|kana|nghĩa|loại\nn5|私|わたし|tôi|n\r\n\n";
    const auto = "# kanji|kana|nghĩa\n青|あお|màu xanh (lam, lục)\nthiếu|cột\n";
    expect([...parseViMeanings(curated)]).toEqual([[viKey("私", "わたし"), "tôi"]]);
    expect([...parseViMeanings(auto)]).toEqual([[viKey("青", "あお"), "màu xanh (lam, lục)"]]);
  });

  it("chuẩn hoá nghĩa về NFC", () => {
    const nfd = "ăn".normalize("NFD");
    expect(parseViMeanings(`食べる|たべる|${nfd}`).get(viKey("食べる", "たべる"))).toBe("ăn");
  });

  it("trùng khoá trong cùng file: giữ dòng đầu", () => {
    const tsv = "マラソン|マラソン|ma-ra-tông\nマラソン|マラソン|thuốc trừ sâu malathion\n";
    expect(parseViMeanings(tsv).get(viKey("マラソン", "マラソン"))).toBe("ma-ra-tông");
  });
});
