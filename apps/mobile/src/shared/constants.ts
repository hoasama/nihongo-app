import type { ItemType } from "@nihongo/core/shared/types";

export const LEVELS = ["N5", "N4", "N3", "N2", "N1"].map((v) => ({ value: v, label: v }));
export const LEVEL_HINT: Record<string, string> = {
  N5: "Mới bắt đầu",
  N4: "Biết câu cơ bản",
  N3: "Hiểu hội thoại hằng ngày",
  N2: "Đọc được báo đơn giản",
  N1: "Đọc được bài khó",
};
/** Ước chừng số phút học một mục mới (xem trước rồi hỏi hai chiều). */
export const MINUTES_PER_NEW = { word: 0.8, kanji: 1 };

export const NOUN: Record<ItemType, string> = { word: "từ", kanji: "kanji", grammar: "mẫu" };
