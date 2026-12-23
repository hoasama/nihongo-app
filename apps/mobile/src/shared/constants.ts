import type { ItemType } from "@nihongo/core/shared/types";

export const LEVELS = ["N5", "N4", "N3", "N2", "N1"].map((v) => ({ value: v, label: v }));
/** Số từ / kanji mới mỗi ngày của một bộ thẻ (mặc định của bản desktop). */
export const NEW_PER_DAY = 10;

export const NOUN: Record<ItemType, string> = { word: "từ", kanji: "kanji", grammar: "mẫu" };
