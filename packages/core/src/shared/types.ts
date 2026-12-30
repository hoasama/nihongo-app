export type JlptLevel = "N5" | "N4" | "N3" | "N2" | "N1";
export type ItemType = "word" | "kanji" | "grammar";

export interface WordSummary {
  id: number;
  headword: string;
  reading_kana: string;
  jlpt_level: string | null;
  is_common: number;
  /** Nghĩa ngắn (VI, fallback EN) để hiện ở danh sách chọn. */
  gloss?: string | null;
  /** 1 nếu gloss là tiếng Anh (nghĩa đầu chưa có tiếng Việt). */
  gloss_is_en?: number;
}

export interface Sense {
  part_of_speech: string | null;
  gloss_en: string | null;
  gloss_vi: string | null;
}

export interface Sentence {
  id: number;
  jp_text: string;
  furigana: string | null;
  translation_en: string | null;
  translation_vi: string | null; // null = chưa dịch, hiện tiếng Anh
}

export interface WordDetail extends WordSummary {
  reading_romaji: string | null;
  /** 1 = danh từ + ない "không có" (申し訳ない), chia khác 少ない */
  noun_nai: number;
  senses: Sense[];
  sentences: Sentence[];
}

export interface KanjiSummary {
  id: number;
  literal: string;
  meaning_en: string | null;
  meaning_vi: string | null;
  han_viet: string | null; // âm Hán-Việt, vd "Học"
  jlpt_level: string | null;
  stroke_count: number | null;
}

export interface KanjiDetail extends KanjiSummary {
  radical: string | null;
  on_readings: string | null;
  kun_readings: string | null;
  strokes: string[] | null; // path SVG theo thứ tự nét (KanjiVG)
  words: WordSummary[];
}

export interface GrammarSummary {
  id: number;
  title: string;
  jlpt_level: string;
  structure: string | null;
  meaning_vi: string | null;
}

export interface GrammarExample {
  jp: string;
  /** Ký hiệu furigana kiểu OpenJLPT "{漢字|かな}" — có thể vắng với câu không có kanji. */
  furigana?: string;
  vi: string;
}

export interface GrammarDetail extends GrammarSummary {
  meaning_vi: string | null;
  explanation_vi: string | null;
  examples: GrammarExample[];
}

export type DeckCategory = "vocab" | "kanji" | "grammar";
export type DeckKind =
  | "jlpt_vocab"
  | "jlpt_kanji"
  | "jlpt_grammar"
  | "bookmarks_vocab"
  | "bookmarks_kanji";
export type CardDirection = "recognition" | "production";
export type Rating = "again" | "hard" | "good" | "easy";

export interface Deck {
  id: number;
  name: string;
  category: DeckCategory;
  kind: DeckKind;
  level: string | null;
}

export interface DeckCounts {
  due: number;
  newRemaining: number;
}

export interface Card {
  id: number;
  deck_id: number;
  item_type: ItemType;
  item_id: number;
  direction: CardDirection;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  due: string;
}

export interface CardContent {
  cardId: number;
  itemType: ItemType;
  direction: CardDirection;
  japanese: string; // headword, literal kanji hoặc tên mẫu ngữ pháp
  reading: string | null;
  meaning: string | null;
  exampleJp: string | null;
  exampleFurigana: string | null;
  exampleEn: string | null;
  exampleVi: string | null; // null = chưa dịch, hiện tiếng Anh
  strokeCount: number | null;
  level: string | null; // cấp JLPT; null = từ ngoài danh sách
}
