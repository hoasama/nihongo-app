import { computed, reactive } from "vue";
import { getSetting, setSetting } from "@nihongo/core/db/user.repo";
import { getDb } from "../db/client";

/** Giá trị mặc định. Lưu dạng chữ trong bảng settings (cùng tên khoá với bản desktop); "1" là bật, "" là tắt. */
export const settings = reactive({
  srsLevels: "", // "N5,N4"; rỗng: theo các cấp đã có thẻ
  srsNewPerDay: "10",
  srsReviewLimit: "200", // core đọc thẳng từ bảng settings, cả srsWordDirection
  srsWordDirection: "both",
  showFurigana: "1",
  showEnglish: "",
  jpScale: "1",
  autoSpeak: "1",
  ttsVoiceURI: "",
  ttsRate: "1",
  lastBackup: "",
});
type Key = keyof typeof settings;

/** Ước chừng số phút học một mục mới: xem trước rồi hỏi hai chiều; từ vựng chỉ học một chiều thì bớt một câu hỏi (0,2 phút). */
export const minutesPerNew = computed(() => ({ word: settings.srsWordDirection === "both" ? 0.8 : 0.6, kanji: 1 }));

function applyDom() {
  const root = document.documentElement;
  root.classList.toggle("no-furigana", !settings.showFurigana);
  root.style.setProperty("--jp", settings.jpScale);
}

export async function loadSettings() {
  for (const key of Object.keys(settings) as Key[]) settings[key] = (await getSetting(getDb(), key)) ?? settings[key];
  await setSetting(getDb(), "srsReviewLimit", settings.srsReviewLimit); // core coi như không giới hạn nếu chưa ghi
  applyDom();
}

export async function updateSetting(key: Key, value: string) {
  settings[key] = value;
  applyDom();
  await setSetting(getDb(), key, value);
}

// Giao diện sáng / tối nằm ở localStorage: phải có ngay khi mở trang, trước cả cơ sở dữ liệu.
export type Theme = "auto" | "light" | "dark";
const system = matchMedia("(prefers-color-scheme: dark)");
export const getTheme = () => (localStorage.getItem("theme") ?? "auto") as Theme;

export function applyTheme() {
  const theme = getTheme();
  const dark = theme === "auto" ? system.matches : theme === "dark";
  document.documentElement.classList.toggle("ion-palette-dark", dark);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = dark ? "#272a3a" : "#f8f5f2";
}
system.addEventListener("change", applyTheme);

export function setTheme(theme: Theme) {
  localStorage.setItem("theme", theme);
  applyTheme();
}
