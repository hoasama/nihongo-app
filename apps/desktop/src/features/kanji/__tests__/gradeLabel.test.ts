import { describe, it, expect } from "vitest";
import { gradeLabel } from "../gradeLabel";

describe("gradeLabel", () => {
  it("ánh xạ cấp học", () => {
    expect(gradeLabel(1)).toBe("Lớp 1 tiểu học Nhật");
    expect(gradeLabel(6)).toBe("Lớp 6 tiểu học Nhật");
    expect(gradeLabel(8)).toBe("Trung học Nhật (Jōyō)");
    expect(gradeLabel(9)).toBe("Kanji dùng cho tên người (Jinmeiyō)");
    expect(gradeLabel(10)).toBe("Kanji dùng cho tên người (Jinmeiyō)");
  });
  it("không có nhãn", () => {
    expect(gradeLabel(7)).toBeNull();
    expect(gradeLabel(0)).toBeNull();
    expect(gradeLabel(null)).toBeNull();
  });
});
