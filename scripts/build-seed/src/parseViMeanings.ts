import type { WordRecord } from "./parseJmdict";

/** Khoá tra nghĩa tiếng Việt: cách viết + cách đọc (phân biệt từ đồng tự khác âm). */
export const viKey = (headword: string, kana: string) => `${headword}|${kana}`;

/**
 * Đọc file nghĩa tiếng Việt (dòng `#` là chú thích) thành map `kanji|kana` → nghĩa.
 * - vi-curated.tsv: `level|kanji|kana|nghĩa|loại`
 * - vi-auto.tsv:    `kanji|kana|nghĩa`
 * Nhận diện theo số cột. Nghĩa được chuẩn hoá NFC để FTS khớp với chữ người dùng gõ.
 */
export function parseViMeanings(tsv: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of tsv.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const c = line.split("|").map((s) => s.trim());
    const [kanji, kana, vi] = c.length >= 5 ? c.slice(1, 4) : c;
    // Trùng khoá trong cùng file: dòng đầu (nghĩa thông dụng) thắng, như quy tắc giữa các file.
    if (kanji && kana && vi && !out.has(viKey(kanji, kana))) out.set(viKey(kanji, kana), vi.normalize("NFC"));
  }
  return out;
}

/**
 * Đọc kanji-vi.tsv (`literal|nghĩa|hán_việt`). Cột 3 tuỳ chọn: bỏ trống = giữ âm KANJIDIC2,
 * "-" = xoá (kokuji không có âm Hán-Việt), còn lại = thay thế.
 */
export function parseKanjiVi(tsv: string): Map<string, { meaning: string; hanViet?: string | null }> {
  const out = new Map<string, { meaning: string; hanViet?: string | null }>();
  for (const line of tsv.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [literal, meaning, hv] = line.split("|").map((s) => s.trim().normalize("NFC"));
    if (!literal || !meaning) continue;
    out.set(literal, { meaning, ...(hv ? { hanViet: hv === "-" ? null : hv } : {}) });
  }
  return out;
}

/** Đọc sentences-vi.tsv (`câu tiếng Nhật|nghĩa Việt`). */
export function parseSentencesVi(tsv: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of tsv.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [jp, vi] = line.split("|").map((s) => s.trim());
    if (!jp || !vi || out.has(jp)) throw new Error(`sentences-vi.tsv: dòng thiếu cột hoặc trùng câu: ${line}`);
    out.set(jp, vi.normalize("NFC"));
  }
  return out;
}

/** Đọc vi-homonyms.tsv (`ent_seq|cách viết|nghĩa`), nghĩa trống = lấy theo khoá kanji|kana. */
export function parseHomonyms(tsv: string): Map<number, { headword: string; vi: string }> {
  const out = new Map<number, { headword: string; vi: string }>();
  for (const line of tsv.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [id, headword, vi] = line.split("|").map((s) => s.trim());
    out.set(Number(id), { headword, vi: vi.normalize("NFC") });
  }
  return out;
}

const better = (a: WordRecord, b: WordRecord) =>
  Number(b.is_common) - Number(a.is_common) || (a.freq_rank ?? 1e9) - (b.freq_rank ?? 1e9);

/**
 * Gán nghĩa Việt cho từng từ JMdict (theo chỉ số trong `words`). Trả thêm các khoá không khớp.
 * Khớp đúng kanji+kana trước; khoá còn lại thử lần lượt (chọn từ thông dụng nhất, chưa có nghĩa):
 *  1. cùng cách viết, khác cách đọc (四|よん → entry 四 đọc し)
 *  2. bỏ đuôi する (勉強する → 勉強)
 *  3. từ chỉ viết kana mà JMdict ghi bằng kanji (する → 為る), khớp theo cách đọc, ưu tiên entry &uk;
 * Nhiều mục trùng cả kanji+kana (バス: xe buýt / bồn tắm / cá vược) thì chỉ mục có trong `homonyms`, không thì mục
 * có cấp JLPT (`levels`), không thì mục thông dụng nhất nhận nghĩa Việt; các mục còn lại trả về ở `others`.
 * `kanjiForm`: cách viết gốc của mục đã đổi sang kana (する ← 為る), file nghĩa có thể ghi theo cách đó.
 */
export function assignViMeanings(
  words: WordRecord[],
  vi: Map<string, string>,
  homonyms: ReturnType<typeof parseHomonyms> = new Map(),
  levels: Map<number, unknown> = new Map(),
  kanjiForm: Map<number, string> = new Map(),
) {
  const byIdx = new Map<number, string>();
  const used = new Set<string>();
  const others = new Set<number>();
  const same = new Map<string, number[]>();
  words.forEach((w, i) => {
    const key = viKey(w.headword, w.reading_kana);
    const g = same.get(key);
    if (g) g.push(i);
    else same.set(key, [i]);
  });
  for (const g of same.values()) {
    if (g.length < 2) continue;
    const pick = [homonyms, levels].map((m) => g.filter((i) => m.has(words[i].ent_seq))).find((x) => x.length);
    const keep = pick ?? [[...g].sort((a, b) => better(words[a], words[b]))[0]];
    for (const i of g) if (!keep.includes(i)) others.add(i);
  }
  words.forEach((w, i) => {
    if (others.has(i)) return;
    // Khoá chữ Hán trước: こと ← 事 là "việc", còn khoá こと|こと là trợ từ.
    const keys = [kanjiForm.get(w.ent_seq) ?? w.headword, w.headword].map((h) => viKey(h, w.reading_kana));
    const key = keys.find((k) => vi.has(k)) ?? keys[1];
    const m = homonyms.get(w.ent_seq)?.vi || vi.get(key);
    if (m) {
      byIdx.set(i, m);
      used.add(key);
    }
  });
  const byHead = new Map<string, number[]>();
  const byKana = new Map<string, number[]>();
  words.forEach((w, i) => {
    byHead.set(w.headword, [...(byHead.get(w.headword) ?? []), i]);
    byKana.set(w.reading_kana, [...(byKana.get(w.reading_kana) ?? []), i]);
  });
  const missed: string[] = [];
  for (const [key, m] of vi) {
    if (used.has(key)) continue;
    const [kanji, kana] = key.split("|");
    const base = kanji.endsWith("する") ? kanji.slice(0, -2) : null;
    const tries = [
      byHead.get(kanji) ?? [],
      base ? (byHead.get(base) ?? []).filter((i) => words[i].reading_kana === kana.slice(0, -2)) : [],
      // ưu tiên entry gắn &uk;: する → 為る, không phải 擦る (thông dụng hơn nhưng viết bằng kanji)
      kanji === kana ? (byKana.get(kana) ?? []).filter((i) => words[i].usually_kana) : [],
      kanji === kana ? (byKana.get(kana) ?? []) : [],
    ];
    const pick = tries
      .map((c) => c.filter((i) => !byIdx.has(i) && !others.has(i)).sort((a, b) => better(words[a], words[b]))[0])
      .find((i) => i !== undefined);
    if (pick === undefined) missed.push(key);
    else byIdx.set(pick, m);
  }
  return { byIdx, missed, others };
}
