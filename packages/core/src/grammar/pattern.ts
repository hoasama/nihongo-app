// Biến dữ liệu ngữ pháp dạng chữ (structure, title, explanation) thành phần nhỏ để hiển thị.
import { conjugate } from "../conjugation/conjugate";
import { highlightSegs, parseFurigana } from "../shared/furigana";

export interface StructureToken {
  /** slot: chỗ điền (N1, V-て…) · jp: phần tiếng Nhật cố định · note: dấu "/", "…", ghi chú */
  kind: "slot" | "jp" | "note";
  text: string;
}

const JP = /[\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Han}]/u;
const isNote = (w: string) => /^[(（]/.test(w) || !/\p{L}/u.test(w);

/** "N1 は N2 です" → [N1] は [N2] です; "V-て ＋ ください" → [V-て] ください. */
export function parseStructure(s: string): StructureToken[] {
  const out: StructureToken[] = [];
  // Các vế nối bằng "+"; dấu "+" trong ngoặc không tính
  for (const [piece] of s.matchAll(/(?:[(（][^)）]*[)）]|[^+＋(（])+/g)) {
    let prev: StructureToken | undefined; // chỉ gộp các chữ trong cùng một vế
    // Mỗi "chữ" cách nhau bằng khoảng trắng; khoảng trắng trong ngoặc không tính
    for (const [w] of piece.matchAll(/、|(?:[(（][^)）]*[)）]|[^\s、(（])+/g)) {
      const kind = isNote(w) ? "note" : JP.test(w.match(/\p{L}/u)![0]) ? "jp" : "slot";
      const joins = prev && (prev.kind === kind || (prev.kind === "slot" && /^[(（]/.test(w)));
      if (joins) prev!.text += ` ${w}`;
      else out.push((prev = { kind, text: w }));
    }
  }
  return out;
}

/**
 * Tách giải thích thành từng ý. Dấu chấm chỉ là hết câu khi sau nó không phải chữ thường ("là... nhất" là một câu);
 * dấu ";" chỉ tách khi ý sau mở đầu bằng một mẫu 「…」 mới.
 */
export const splitExplanation = (s: string) => s.split(/(?<=\.)\s+(?!\p{Ll})|;\s+(?=「)/u).filter(Boolean);

/** Phần tiếng Nhật cố định trong tên mẫu: "〜は〜です" → は, です. */
export const titleParts = (title: string) =>
  title
    .replace(/[(（][^)）]*[)）]/g, "")
    .split(/[〜/／\s]+/)
    .filter((p) => JP.test(p));

// Mẫu chia được, theo tên trong scripts/build-seed/content: [phần đứng trước trong ví dụ, từ để chia, mã loại từ, kiểu]
export const CONJUGABLE: Record<string, [string, string, string, "polite" | "plain"]> = {
  "〜は〜です": ["学生", "", "adj-na", "polite"],
  "〜じゃありません": ["学生", "", "adj-na", "polite"],
  "〜でした": ["学生", "", "adj-na", "polite"],
  "〜だ": ["学生", "", "adj-na", "plain"],
  "〜ます / 〜ません": ["食べ", "る", "v1", "polite"],
  "〜ました / 〜ませんでした": ["食べ", "る", "v1", "polite"],
  "〜ない": ["食べ", "る", "v1", "plain"],
  "〜た": ["食べ", "る", "v1", "plain"],
  "〜たいです": ["食べ", "たい", "adj-i", "polite"],
  "〜ている": ["食べ", "ている", "v1", "plain"],
  "〜がほしい": ["水が", "ほしい", "adj-i", "plain"],
  "〜が好き / 〜が嫌い": ["音楽が", "好き", "adj-na", "plain"],
  "〜が上手 / 〜が下手": ["歌が", "上手", "adj-na", "plain"],
  "〜がある / 〜がいる": ["本が", "ある", "v5r-i", "plain"],
};
const LABELS = ["Khẳng định", "Phủ định", "Quá khứ", "Quá khứ phủ định"];
const FORM_IDS = {
  verb: { polite: ["masu", "masen", "mashita", "masendeshita"], plain: ["dict", "nai", "ta", "nakatta"] },
  adj: { polite: ["polite", "politeneg", "politepast", "politepastneg"], plain: ["plain", "neg", "past", "pastneg"] },
};

/** Bốn thể khẳng định / phủ định / quá khứ của mẫu; rỗng nếu mẫu không chia. */
export function formsOf(title: string, as?: "polite" | "plain"): { label: string; form: string; example: string }[] {
  const def = CONJUGABLE[title];
  if (!def) return [];
  const [before, word, pos, style] = [def[0], def[1], def[2], as ?? def[3]];
  const table = conjugate(word, word, [pos])!;
  return FORM_IDS[table.kind][style].map((id, i) => {
    const form = table.forms.find((f) => f.id === id)!.w;
    return { label: LABELS[i], form, example: before + form };
  });
}

/** Các đoạn cần tô màu trong câu ví dụ của mẫu: phần cố định và các dạng chia của nó. */
export function highlightsOf(title: string): string[] {
  // Mẫu có từ riêng để chia (ている, ほしい…) thì ví dụ dùng cả dạng thường lẫn lịch sự.
  // Các mẫu khác (です, ます, ない…) tên mẫu đã đủ; thêm る, た sẽ tô nhầm động từ bất kỳ.
  const own = (CONJUGABLE[title]?.[1].length ?? 0) > 1;
  const forms = own ? [...formsOf(title, "plain"), ...formsOf(title, "polite")] : [];
  return [...new Set([...titleParts(title), ...forms.map((f) => f.form)])];
}

/** Câu ví dụ có chứa phần cố định của mẫu, tức là che đi thì thành câu điền chỗ trống. */
export const hasCloze = (text: string, title: string): boolean =>
  highlightSegs(parseFurigana(text), highlightsOf(title)).some((s) => s.hl);
