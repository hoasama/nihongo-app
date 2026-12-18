/** Nhãn tiếng Việt cho cột `grade` của KANJIDIC; null nếu không có nhãn. */
export function gradeLabel(grade: number | null | undefined): string | null {
  if (grade == null) return null;
  if (grade >= 1 && grade <= 6) return `Lớp ${grade} tiểu học Nhật`;
  if (grade === 8) return "Trung học Nhật (Jōyō)";
  if (grade === 9 || grade === 10) return "Kanji dùng cho tên người (Jinmeiyō)";
  return null;
}
