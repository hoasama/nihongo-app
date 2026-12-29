// Câu hỏi trắc nghiệm cho thẻ ngữ pháp: điền chỗ trống, hoặc chọn mẫu nếu câu ví dụ không che được.
import { highlightSegs, parseFurigana, type FuriganaSeg } from "../shared/furigana";
import type { GrammarDetail, GrammarSummary } from "../shared/types";
import { highlightsOf, titleParts } from "./pattern";

export interface GrammarQuestion {
  /** cloze: điền chỗ trống · pattern: câu này dùng mẫu nào · meaning: mẫu nào có nghĩa này (mẫu không có ví dụ) */
  kind: "cloze" | "pattern" | "meaning";
  /** câu ví dụ; ở dạng cloze, đoạn hl là đáp án cần che */
  segs: FuriganaSeg[];
  vi: string | null;
  answer: string;
  options: string[];
}

// Thay cho nhau được trong nhiều câu mà nghĩa ghi trong dữ liệu không giống nhau: không đưa vào cùng một câu hỏi.
const INTERCHANGEABLE = [["は", "が"], ["へ", "に"], ["ので", "から", "て", "ために"], ["けど", "けれども", "が", "のに"], ["らしい", "みたい", "ようだ", "そうだ"]];

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const shuffle = <T>(list: T[]): T[] =>
  list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const words = (s: string | null) => new Set(s?.toLowerCase().match(/\p{L}{2,}/gu));

/** Gộp các đoạn hl liền nhau: 行(い) · きます → 行きます. */
function mergeRuns(segs: FuriganaSeg[]): FuriganaSeg[] {
  const out: FuriganaSeg[] = [];
  for (const s of segs) {
    const last = out.at(-1);
    if (s.hl && last?.hl) out[out.length - 1] = { base: last.base + s.base, hl: true };
    else out.push(s);
  }
  return out;
}

/**
 * `sameLevel`: các mẫu cùng cấp, nguồn của đáp án nhiễu.
 * shortcut: đáp án nhiễu tránh mẫu trùng chữ trong nghĩa, không hiểu ngữ cảnh nên đôi khi vẫn có hai đáp án đều hợp;
 * cần chắc chắn thì soạn sẵn đáp án nhiễu trong scripts/build-seed/content.
 */
export function makeQuestion(g: GrammarDetail, sameLevel: GrammarSummary[]): GrammarQuestion {
  const own = highlightsOf(g.title);
  const examples = g.examples.map((e) => ({ vi: e.vi ?? null, segs: mergeRuns(highlightSegs(parseFurigana(e.furigana ?? e.jp), own)) }));
  const clozes = examples.filter((e) => e.segs.some((s) => s.hl));
  const ex = clozes.length ? pick(clozes) : examples.length ? pick(examples) : undefined;
  const kind = clozes.length ? "cloze" : ex ? "pattern" : "meaning";
  const answer = kind === "cloze" ? pick(ex!.segs.filter((s) => s.hl)).base : g.title;

  const banned = new Set([answer, ...(kind === "cloze" ? own : []), ...INTERCHANGEABLE.filter((x) => x.includes(answer)).flat()]);
  const meaning = words(g.meaning_vi);
  const seen = new Set<string>();
  const wrong = shuffle(sameLevel)
    .flatMap((o) => {
      const overlap = [...words(o.meaning_vi)].filter((w) => meaning.has(w)).length;
      return (kind === "cloze" ? titleParts(o.title) : [o.title]).map((text) => ({ text, overlap }));
    })
    .sort((a, b) => a.overlap - b.overlap) // giống nghĩa thì xếp cuối, chỉ dùng khi thiếu; 尊敬語, 謙譲語 là tên bài, không điền được
    .filter(({ text }) => !banned.has(text) && !/語$/.test(text) && !seen.has(text) && seen.add(text));
  const safe = wrong.filter((w) => !w.overlap);
  // Độ dài gần đáp án để không đoán được bằng mắt.
  const near = (safe.length >= 3 ? safe : wrong.slice(0, 3)).sort((a, b) => Math.abs(a.text.length - answer.length) - Math.abs(b.text.length - answer.length));
  const options = shuffle([answer, ...shuffle(near.slice(0, 6)).slice(0, 3).map((w) => w.text)]);

  return {
    kind,
    // Chỉ che phần được hỏi; phần khác của mẫu vẫn hiện để làm gợi ý (9時から＿＿).
    segs: (ex?.segs ?? []).map((s) => (s.hl && !(kind === "cloze" && s.base === answer) ? { ...s, hl: false } : s)),
    vi: ex ? ex.vi : g.meaning_vi,
    answer,
    options,
  };
}
