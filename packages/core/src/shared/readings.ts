/** Tách âm on/kun của kanji. "ひと.つ" → gốc "ひと" + okurigana "つ"; "-" (tiền/hậu tố) bỏ khi đọc. */
export function parseReadings(s: string | null) {
  return (s ?? "")
    .split(/[、,]\s*/)
    .filter(Boolean)
    .map((r) => {
      const [stem, oku] = r.split(".");
      return { stem, oku, spoken: r.replace(/[.\-]/g, "") };
    });
}
