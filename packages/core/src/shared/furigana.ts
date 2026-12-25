export interface FuriganaSeg {
  base: string;
  rt?: string;
  /** đoạn cần tô màu (chỉ có khi gọi highlightSegs) */
  hl?: boolean;
}

/** Tách ký hiệu furigana của OpenJLPT: "もう{会|あ}った" → もう · 会(あ) · った. */
export function parseFurigana(t: string): FuriganaSeg[] {
  const segs: FuriganaSeg[] = [];
  let last = 0;
  for (const m of t.matchAll(/\{([^|{}]+)\|([^|{}]+)\}/g)) {
    if (m.index > last) segs.push({ base: t.slice(last, m.index) });
    segs.push({ base: m[1], rt: m[2] });
    last = m.index + m[0].length;
  }
  if (last < t.length) segs.push({ base: t.slice(last) });
  return segs;
}

/** Ghép cách đọc lên phần chữ Hán: (開けません, あけません) → "{開|あ}けません". Không khớp được thì đặt cách đọc trên cả từ. */
export function toFurigana(written: string, kana: string): string {
  if (written === kana) return written;
  const parts = written.match(/[ぁ-ゖァ-ヺー]+|[^ぁ-ゖァ-ヺー]+/g) ?? [];
  const isKana = (p: string) => /^[ぁ-ゖァ-ヺー]/.test(p);
  const m = new RegExp(`^${parts.map((p) => (isKana(p) ? p : "(.+?)")).join("")}$`).exec(kana);
  if (!m) return `{${written}|${kana}}`;
  let i = 1;
  return parts.map((p) => (isKana(p) ? p : `{${p}|${m[i++]}}`)).join("");
}

/** Bỏ cách đọc, giữ chữ Hán trơn (cho TTS đọc tự nhiên): "{会|あ}った" → 会った. */
export const furiganaToPlain = (t: string) => parseFurigana(t).map((s) => s.base).join("");

/**
 * Đánh dấu các đoạn `parts` trong câu, chữ Hán có furigana thì tô cả cụm.
 * Trợ từ một chữ (は, が…) chỉ nhận khi chữ sau không phải hiragana, để khỏi tô nhầm giữa từ (は trong はな).
 * shortcut: chỉ so chữ nên đôi khi tô thừa (って trong 行って); cần đúng tuyệt đối thì đánh dấu sẵn vị trí trong
 * dữ liệu ví dụ. Đừng dùng Intl.Segmenter: nó cắt sai phần hiragana (食|べた|ばかり), mất nhiều chỗ tô đúng.
 */
export function highlightSegs(segs: FuriganaSeg[], parts: string[]): FuriganaSeg[] {
  const plain = segs.map((s) => s.base).join("");
  const on = new Set<number>();
  for (const p of parts)
    for (let i = plain.indexOf(p); p && i >= 0; i = plain.indexOf(p, i + 1))
      if (p.length > 1 || !/[ぁ-ゖ]/.test(p) || !/[ぁ-ゖ]/.test(plain[i + 1] ?? "")) for (let j = 0; j < p.length; j++) on.add(i + j);
  const out: FuriganaSeg[] = [];
  let at = 0;
  for (const s of segs) {
    const marks = [...s.base].map((_, i) => on.has(at + i));
    at += s.base.length;
    if (s.rt) {
      out.push(marks.includes(true) ? { ...s, hl: true } : s);
      continue;
    }
    [...s.base].forEach((c, i) => {
      if (i > 0 && marks[i] === marks[i - 1]) out[out.length - 1].base += c;
      else out.push(marks[i] ? { base: c, hl: true } : { base: c });
    });
  }
  return out;
}

/** Che các đoạn đã đánh dấu thành chỗ trống; các đoạn liền nhau thành một chỗ. */
export const blankSegs = (segs: FuriganaSeg[]): FuriganaSeg[] =>
  segs.flatMap((s, i) => (!s.hl ? [s] : segs[i - 1]?.hl ? [] : [{ base: "＿＿＿", hl: true }]));
