// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import ConjugationTable from "../ConjugationTable.vue";
import { VERB_FORMS } from "@nihongo/core/conjugation/conjugate";

const SpeakButton = { props: ["text"], template: "<button />" };
const mountWith = (headword: string, reading_kana: string, pos: string, noun_nai = 0) =>
  mount(ConjugationTable, {
    props: { word: { headword, reading_kana, noun_nai, senses: [{ part_of_speech: pos, gloss_en: "", gloss_vi: null }] } },
    global: { stubs: { SpeakButton, LevelTag: true, RouterLink: { template: "<a><slot /></a>" } } },
  });

describe("ConjugationTable", () => {
  it("hiện bảng chia cho động từ", () => {
    const w = mountWith("食べる", "たべる", "&v1;,&vt;");
    expect(w.text()).toContain("Chia động từ");
    expect(w.text()).toContain("Nhóm II");
    expect(w.text()).toContain("食べて");
    expect(w.findAll("tr")).toHaveLength(VERB_FORMS.length);
  });

  it("động từ mặc định thu gọn, kể cả sau khi mở rồi sang từ khác; tính từ vẫn mở", async () => {
    const w = mountWith("食べる", "たべる", "&v1;,&vt;");
    const isOpen = () => w.find("details").element.open;
    expect(isOpen()).toBe(false);
    w.find("details").element.open = true; // người dùng bấm mở
    const senses = [{ part_of_speech: "&v5m;", gloss_en: "", gloss_vi: null }];
    await w.setProps({ word: { headword: "飲む", reading_kana: "のむ", noun_nai: 0, senses } });
    expect(isOpen()).toBe(false);
    expect(mountWith("高い", "たかい", "&adj-i;").find("details").element.open).toBe(true);
  });

  it("danh từ + ない (noun_nai từ DB) hiện なさそう", () => {
    expect(mountWith("違いない", "ちがいない", "&adj-i;", 1).text()).toContain("違いなさそう");
  });

  it("không render gì với danh từ", () => {
    expect(mountWith("本", "ほん", "&n;").find("details").exists()).toBe(false);
  });
});
