// @vitest-environment node
import { ref } from "vue";
import { describe, expect, it } from "vitest";
import { useConjRound } from "../useConjRound";

const VERBS = "書く:かく 聞く:きく 歩く:あるく 泣く:なく 引く:ひく 置く:おく 着く:つく 働く:はたらく 開く:あく 咲く:さく 吹く:ふく 焼く:やく".split(" ");
const words = (n: number) => ref(VERBS.slice(0, n).map((v, id) => ({ id, headword: v.split(":")[0], reading_kana: v.split(":")[1], gloss: null, noun_nai: 0, pos: "&v5k;" })));

describe("useConjRound", () => {
  it("một lượt 10 từ khác nhau; câu sai hỏi lại cuối lượt, chỉ tính điểm lần đầu", () => {
    const r = useConjRound(words(12), () => "verb", () => ["te"]);
    expect(new Set(r.queue.value.map((x) => x.word.id)).size).toBe(10);
    const answer = (a: string) => {
      r.answer.value = a;
      r.submit(); // chấm
      r.submit(); // sang câu
    };
    const missed = r.q.value!.word.id;
    answer("sai");
    for (let i = 0; i < 9; i++) answer(r.q.value!.form.k);
    expect(r.done.value).toBe(false);
    expect(r.q.value!.word.id).toBe(missed);
    answer(r.q.value!.form.k);
    expect([r.done.value, r.right.value, r.size.value]).toEqual([true, 9, 10]);
    r.start();
    expect([r.done.value, r.right.value, r.queue.value.length]).toEqual([false, 0, 10]);
  });

  it("ít từ hơn 10 thì lượt ngắn lại; không có từ thì không phải là xong", () => {
    expect(useConjRound(words(3), () => "verb", () => ["te"]).size.value).toBe(3);
    expect(useConjRound(words(0), () => "verb", () => ["te"]).done.value).toBe(false);
  });
});
