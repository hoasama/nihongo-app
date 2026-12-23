// @vitest-environment node
import { describe, it, expect } from "vitest";
import { conjugate, writtenForms } from "../conjugate";
import type { WordDetail } from "../../shared/types";

const f = (w: string, k: string, pos: string, id: string) =>
  conjugate(w, k, [pos])?.forms.find((x) => x.id === id);

it("writtenForms: từ chia được có cả dạng đã chia, danh từ chỉ có chính nó", () => {
  const word = (headword: string, reading_kana: string, part_of_speech: string) =>
    writtenForms({ headword, reading_kana, noun_nai: 0, senses: [{ part_of_speech }] } as WordDetail);
  expect(word("食べる", "たべる", "&v1;")).toEqual(expect.arrayContaining(["食べる", "食べました", "食べて"]));
  expect(word("猫", "ねこ", "&n;")).toEqual(["猫"]);
});

describe("conjugate", () => {
  it("nhóm I theo đuôi, kể cả る nhóm I (帰る)", () => {
    expect(f("書く", "かく", "&v5k;", "te")?.w).toBe("書いて");
    expect(f("泳ぐ", "およぐ", "&v5g;", "ta")?.w).toBe("泳いだ");
    expect(f("帰る", "かえる", "&v5r;,&vi;", "nai")?.w).toBe("帰らない");
    expect(f("飲む", "のむ", "&v5m;", "pot")?.k).toBe("のめる");
    expect(f("待つ", "まつ", "&v5t;", "vol")?.w).toBe("待とう");
    expect(f("買う", "かう", "&v5u;", "nai")?.w).toBe("買わない");
  });

  it("ngoại lệ nhóm I: 行く, 問う, ある, くださる", () => {
    expect(f("行く", "いく", "&v5k-s;", "te")?.w).toBe("行って");
    expect(f("問う", "とう", "&v5u-s;", "ta")?.w).toBe("問うた");
    expect(f("有る", "ある", "&v5r-i;", "nai")?.k).toBe("ない");
    expect(f("有る", "ある", "&v5r-i;", "pot")).toBeUndefined();
    expect(f("下さる", "くださる", "&v5aru;", "masu")?.k).toBe("くださいます");
    expect(f("下さる", "くださる", "&v5aru;", "imp")?.k).toBe("ください");
  });

  it("nhóm II, くれる, 来る, する, danh từ + する", () => {
    expect(f("食べる", "たべる", "&v1;,&vt;", "pass")?.w).toBe("食べられる");
    expect(f("呉れる", "くれる", "&v1-s;", "imp")?.k).toBe("くれ");
    expect(f("来る", "くる", "&vk;", "nai")).toEqual({ id: "nai", name: "Thể ない (phủ định)", level: "N5", w: "来ない", k: "こない" });
    expect(f("為る", "する", "&vs-i;", "pot")?.k).toBe("できる");
    const t = conjugate("勉強", "べんきょう", ["&n;,&vs;,&vt;"]);
    expect(t?.title).toBe("Chia động từ (+ する)");
    expect(t?.forms.find((x) => x.id === "te")?.w).toBe("勉強して");
  });

  it("sai khiến bị động (N4) và 〜ず (N3)", () => {
    expect(f("書く", "かく", "&v5k;", "causpass")?.w).toBe("書かされる");
    expect(f("話す", "はなす", "&v5s;", "causpass")?.w).toBe("話させられる");
    expect(f("食べる", "たべる", "&v1;", "causpass")?.w).toBe("食べさせられる");
    expect(f("来る", "くる", "&vk;", "causpass")?.k).toBe("こさせられる");
    expect(f("書く", "かく", "&v5k;", "zu")).toMatchObject({ w: "書かず", level: "N3" });
    expect(f("為る", "する", "&vs-i;", "zu")?.k).toBe("せず");
    expect(f("来る", "くる", "&vk;", "zu")?.k).toBe("こず");
  });

  it("thể bổ sung của động từ, kể cả ngoại lệ ある / くださる / する / 来る", () => {
    expect(f("書く", "かく", "&v5k;", "masendeshita")?.w).toBe("書きませんでした");
    expect(f("飲む", "のむ", "&v5m;", "mashou")?.w).toBe("飲みましょう");
    expect(f("食べる", "たべる", "&v1;", "tai")?.w).toBe("食べたい");
    expect(f("行く", "いく", "&v5k-s;", "tari")?.w).toBe("行ったり");
    expect(f("聞く", "きく", "&v5k;", "nagara")?.w).toBe("聞きながら");
    expect(f("買う", "かう", "&v5u;", "nakereba")?.w).toBe("買わなければ");
    expect(f("来る", "くる", "&vk;", "naide")?.k).toBe("こないで");
    expect(f("来る", "くる", "&vk;", "nasai")?.k).toBe("きなさい");
    expect(f("為る", "する", "&vs-i;", "zuni")?.k).toBe("せずに");
    expect(f("有る", "ある", "&v5r-i;", "nakute")?.k).toBe("なくて");
    expect(f("有る", "ある", "&v5r-i;", "nakereba")?.k).toBe("なければ");
    expect(f("有る", "ある", "&v5r-i;", "tai")).toBeUndefined();
    expect(f("下さる", "くださる", "&v5aru;", "masendeshita")?.k).toBe("くださいませんでした");
    expect(f("下さる", "くださる", "&v5aru;", "nagara")?.k).toBe("くださりながら");
  });

  it("thể bổ sung của tính từ い / な", () => {
    expect(f("高い", "たかい", "&adj-i;", "politepast")?.w).toBe("高かったです");
    expect(f("いい", "いい", "&adj-ix;", "politeneg")?.w).toBe("よくないです");
    expect(f("いい", "いい", "&adj-ix;", "sa")?.w).toBe("よさ");
    expect(f("寒い", "さむい", "&adj-i;", "naru")?.w).toBe("寒くなる");
    expect(f("静か", "しずか", "&adj-na;", "politepastneg")?.w).toBe("静かじゃありませんでした");
    expect(f("元気", "げんき", "&adj-na;", "naru")?.w).toBe("元気になる");
    expect(f("静か", "しずか", "&adj-na;", "nakereba")?.w).toBe("静かじゃなければ");
  });

  it("tính từ い (kể cả いい → よ) và な", () => {
    expect(f("高い", "たかい", "&adj-i;", "pastneg")?.w).toBe("高くなかった");
    expect(f("いい", "いい", "&adj-ix;", "neg")?.w).toBe("よくない");
    expect(f("いい", "いい", "&adj-ix;", "sou")?.w).toBe("よさそう");
    expect(f("静か", "しずか", "&adj-na;", "attr")?.w).toBe("静かな");
  });

  it("từ ghép với いい chia theo よい; かわいい thì không", () => {
    expect(f("格好いい", "かっこいい", "&adj-ix;", "neg")).toMatchObject({ w: "格好よくない", k: "かっこよくない" });
    expect(f("仲の良い", "なかのいい", "&adj-ix;", "past")).toMatchObject({ w: "仲の良かった", k: "なかのよかった" });
    expect(f("心地よい", "ここちよい", "&adj-ix;", "te")?.w).toBe("心地よくて");
    expect(f("かわいい", "かわいい", "&adj-i;", "neg")?.w).toBe("かわいくない");
  });

  it("ない (không có) → なさそう, なさすぎる; 少ない giữ nguyên quy tắc", () => {
    expect(f("無い", "ない", "&adj-i;", "sou")).toMatchObject({ w: "無さそう", k: "なさそう" });
    expect(f("仕方がない", "しかたがない", "&adj-i;", "sugi")?.w).toBe("仕方がなさすぎる");
    const forms = conjugate("申し訳ない", "もうしわけない", ["&adj-i;"], true)!.forms; // danh từ + ない
    expect(forms.find((x) => x.id === "sou")?.w).toBe("申し訳なさそう");
    for (const [w, k] of [["少ない", "すくない"], ["危ない", "あぶない"], ["汚い", "きたない"], ["幼い", "おさない"]])
      expect(f(w, k, "&adj-i;", "sou")?.k).toBe(k.slice(0, -1) + "そう");
  });

  it("không phải động/tính từ → null; lấy mã chia được đầu tiên trong các nghĩa", () => {
    expect(conjugate("本", "ほん", ["&n;"])).toBeNull();
    expect(conjugate("来る", "くる", [null, "&vk;"])?.group).toBe("Nhóm III");
  });
});
