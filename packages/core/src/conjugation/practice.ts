// Logic phần luyện chia thể: chọn câu hỏi ngẫu nhiên và chấm câu trả lời.
import { toHiragana, toRomaji } from "wanakana";
import { conjugate, type ConjForm, type ConjKind } from "./conjugate";
import type { ConjugatableWord } from "../db/words.repo";

export interface Question {
  word: ConjugatableWord;
  /** dạng từ điển để hiện đề bài (vd 勉強 → 勉強する) */
  base: ConjForm;
  form: ConjForm;
}

/** Bảng chia hợp lệ cho bài luyện: đúng loại; động từ bỏ danh từ + する để tập trung vào động từ thật. */
function tableFor(w: ConjugatableWord, kind: ConjKind) {
  const t = conjugate(w.headword, w.reading_kana, w.pos.split("|"), !!w.noun_nai);
  if (!t || t.kind !== kind || t.title.includes("+ する")) return null;
  return t;
}

/** Lọc vốn từ dùng được cho `kind`. */
export const practicePool = (words: ConjugatableWord[], kind: ConjKind) =>
  words.filter((w) => tableFor(w, kind) !== null);

export function pickQuestion(
  pool: ConjugatableWord[],
  kind: ConjKind,
  formIds: string[],
  rand: () => number = Math.random,
): Question | null {
  for (let tries = 0; tries < 20 && pool.length; tries++) {
    const word = pool[Math.floor(rand() * pool.length)];
    const t = tableFor(word, kind);
    if (!t) continue;
    // Đề bài là dạng từ điển; tính từ な dùng từ gốc (静か), không phải thể thường (静かだ).
    const base = kind === "adj" ? { ...t.forms[0], w: word.headword, k: word.reading_kana } : t.forms[0];
    // Bỏ thể trùng đề bài (thể từ điển, 高い thể thường); ある không có thể khả năng...
    const forms = t.forms.filter((f) => formIds.includes(f.id) && f.k !== base.k);
    if (!forms.length) continue;
    return { word, base, form: forms[Math.floor(rand() * forms.length)] };
  }
  return null;
}

// NFKC: bàn phím Nhật gõ chữ rộng (ｎ, ｋａｉｔｅ); katakana thì đổi về hiragana.
export const clean = (s: string) => s.replace(/\s+/g, "").normalize("NFKC").toLowerCase();
export const toKana = (s: string) => toHiragana(clean(s));

/** Đúng nếu khớp dạng kana hoặc dạng viết; nhận cả romaji (kaite → かいて). Hai phía luôn đổi về cùng một dạng rồi mới so. */
export function isCorrect(input: string, form: ConjForm): boolean {
  const a = toKana(input);
  if (!a) return false;
  // So thêm bằng romaji: "katazukeru" đổi ra kana thành ず, không khớp かたづける. Gõ kana thì vẫn phải phân biệt ず/づ.
  return a === toKana(form.k) || a === toKana(form.w) || clean(input) === toRomaji(form.k);
}
