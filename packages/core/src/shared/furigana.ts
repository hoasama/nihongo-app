export interface FuriganaSeg {
  base: string;
  rt?: string;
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
