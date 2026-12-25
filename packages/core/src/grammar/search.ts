// Tìm mẫu ngữ pháp theo tiếng Nhật, romaji hoặc nghĩa Việt (có dấu hay không dấu).
import { toHiragana } from "wanakana";
import { clean, toKana } from "../conjugation/practice";
import type { GrammarSummary } from "../shared/types";

/** Bỏ khoảng trắng và dấu ~ các kiểu: "~ て ください" = "〜てください". */
const compact = (s: string) => clean(s).replace(/[〜~]/g, "");
/** Bỏ dấu tiếng Việt; dấu đục của kana (が) nằm ngoài khoảng này nên còn nguyên. */
const noTone = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

/** Kana của câu gõ, null nếu không phải romaji/kana. Âm cuối đang gõ dở thì bỏ: "kudas" → くだ. */
function kanaOf(query: string): string | null {
  const kana = toKana(query).replace(/[〜~]/g, "");
  const typed = kana.replace(/[a-z]{1,2}$/, "");
  if (!/^[ぁ-ゖー]+$/.test(typed)) return null;
  return typed === kana || typed.length > 1 ? typed : null; // "hay" → は thì quá ngắn, chỉ ra kết quả thừa
}

/** Khớp đúng chữ xếp trước, rồi tới romaji, rồi tới tiếng Việt không dấu; trong mỗi nhóm giữ thứ tự của `list`. */
export function searchGrammar<T extends GrammarSummary>(list: T[], query: string): T[] {
  const text = query.trim().normalize("NFC").toLowerCase();
  const jp = compact(query);
  const kana = kanaOf(query);
  // Đã gõ dấu thì phải đúng dấu; không dấu thì khớp từ đầu một chữ, để "an" ra "ăn" mà không ra "bản".
  const plain = noTone(text) === text ? ` ${text}` : null;
  const rank = (g: T) => {
    const meaning = g.meaning_vi?.toLowerCase() ?? "";
    const forms = [g.title, g.structure ?? ""].map(compact);
    if (meaning.includes(text) || (jp && forms.some((f) => f.includes(jp)))) return 0;
    if (kana && forms.some((f) => toHiragana(f, { passRomaji: true }).includes(kana))) return 1;
    if (plain && ` ${noTone(meaning).replace(/[^\p{L}\p{N}]+/gu, " ")}`.includes(plain)) return 2;
    return 3;
  };
  const ranked = list.map((g) => ({ g, r: rank(g) }));
  return [0, 1, 2].flatMap((r) => ranked.filter((x) => x.r === r).map((x) => x.g));
}
