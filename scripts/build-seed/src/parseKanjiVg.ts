/**
 * Đọc file gộp KanjiVG (kanjivg-YYYYMMDD.xml) thành map chữ → danh sách path `d` theo thứ tự nét.
 * Toạ độ trong khung 109×109 của KanjiVG.
 */
export function parseKanjiVg(xml: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  // Chỉ lấy bản chính `kanji_XXXXX`, bỏ biến thể kiểu `kanji_XXXXX-Kaisho`.
  const block = /<kanji id="kvg:kanji_([0-9a-f]+)">([\s\S]*?)<\/kanji>/g;
  const path = /<path id="kvg:[0-9a-f]+-s(\d+)"[^>]*\sd="([^"]+)"/g;
  for (const [, hex, body] of xml.matchAll(block)) {
    const strokes = [...body.matchAll(path)]
      .map(([, n, d]) => [Number(n), d] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, d]) => d);
    if (strokes.length) out.set(String.fromCodePoint(parseInt(hex, 16)), strokes);
  }
  return out;
}
