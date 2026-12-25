import { ref } from "vue";
import { errorText, generateReading, loadGenerated, saveGenerated } from "@nihongo/core/reading/generate";
import type { ReadingLevel } from "@nihongo/core/reading/readings";
import { getDb } from "../db/client";

// Ở cấp module: rời trang khi đang tạo thì bài vẫn vào danh sách, quay lại vẫn thấy đang tạo hoặc thấy lỗi.
export const generated = ref(loadGenerated());
export const genLoading = ref(false);
export const genError = ref("");

/** Tạo và lưu một bài; trả về id, hoặc undefined nếu lỗi (xem genError). */
export async function generate(level: ReadingLevel, topic: string) {
  if (genLoading.value) return;
  genError.value = "";
  genLoading.value = true;
  try {
    const r = await generateReading(getDb(), level, topic);
    generated.value = [r, ...generated.value];
    saveGenerated(generated.value);
    return r.id;
  } catch (e) {
    genError.value = errorText(e);
  } finally {
    genLoading.value = false;
  }
}

export function removeGenerated(id: string) {
  generated.value = generated.value.filter((r) => r.id !== id);
  saveGenerated(generated.value);
}
