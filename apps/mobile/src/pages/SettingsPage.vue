<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar, alertController, onIonViewWillEnter } from "@ionic/vue";
import { exportUserData, importUserData, parseBackup, resetAllProgress } from "@nihongo/core/db/backup.repo";
import { listActiveLevels } from "@nihongo/core/db/srs.repo";
import { version } from "../../package.json";
import { getDb } from "../db/client";
import seed from "../seed.json";
import Icon from "../shared/Icon.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import SwitchRow from "../shared/SwitchRow.vue";
import { LEVELS } from "../shared/constants";
import { getTheme, minutesPerNew, setTheme, settings, updateSetting, type Theme } from "../shared/settings";
import { useSpeak } from "../shared/useSpeak";

const DIRECTIONS = [
  { value: "recognition", label: "Nhật → Việt" },
  { value: "production", label: "Việt → Nhật" },
  { value: "both", label: "Cả hai chiều" },
];
const THEMES: { value: Theme; label: string }[] = [
  { value: "auto", label: "Theo máy" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];
const SIZES = [
  { value: "0.82", label: "Nhỏ" },
  { value: "1", label: "Vừa" },
  { value: "1.27", label: "Lớn" },
];
const RATES = [
  { value: "0.75", label: "Chậm" },
  { value: "1", label: "Vừa" },
  { value: "1.2", label: "Nhanh" },
];
const STEPPERS = [
  { key: "srsNewPerDay", label: "Mục mới mỗi ngày", hint: "Riêng từ vựng, kanji mỗi cấp", step: 5, min: 5, max: 30 },
  { key: "srsReviewLimit", label: "Giới hạn thẻ ôn", hint: "Phần dư dời sang hôm sau", step: 50, min: 50, max: 1000 },
] as const;

const setting = (key: "srsWordDirection" | "jpScale" | "ttsRate") =>
  computed({ get: () => settings[key], set: (v) => void updateSetting(key, v) });
const direction = setting("srsWordDirection");
const size = setting("jpScale");
const rate = setting("ttsRate");
const themeRef = ref(getTheme());
const theme = computed({ get: () => themeRef.value, set: (v) => setTheme((themeRef.value = v)) });

// Chưa tự chọn cấp thì là các cấp đã học.
const { data: active, refetch } = useQuery({ queryKey: ["active-levels"], queryFn: () => listActiveLevels(getDb()) });
onIonViewWillEnter(() => void refetch());
const levels = computed(() => {
  const chosen = settings.srsLevels ? settings.srsLevels.split(",") : (active.value ?? []);
  return LEVELS.map((l) => l.value).filter((l) => chosen.includes(l));
});
const minutes = computed(() => Math.round(Number(settings.srsNewPerDay) * (levels.value.length || 1) * (minutesPerNew.value.word + minutesPerNew.value.kanji)));
async function askLevels() {
  const alert = await alertController.create({
    header: "Cấp đang học",
    message: "Màn Hôm nay chỉ hiện các cấp này. Thẻ đã học của cấp khác vẫn được ôn.",
    inputs: LEVELS.map((l) => ({ type: "checkbox", ...l, checked: levels.value.includes(l.value) })),
    buttons: [
      { text: "Huỷ", role: "cancel" },
      { text: "Xong", handler: (picked: string[]) => {
        if (!picked.length) return false; // phải có ít nhất một cấp: giữ hộp thoại
        void updateSetting("srsLevels", picked.join());
      } },
    ],
  });
  await alert.present();
}

const { speak } = useSpeak();
const voices = ref<SpeechSynthesisVoice[]>([]);
const loadVoices = () => (voices.value = window.speechSynthesis?.getVoices().filter((v) => v.lang.toLowerCase().startsWith("ja")) ?? []);
onMounted(() => {
  loadVoices();
  window.speechSynthesis?.addEventListener?.("voiceschanged", loadVoices);
});
onUnmounted(() => window.speechSynthesis?.removeEventListener?.("voiceschanged", loadVoices));
const voiceName = computed(() => voices.value.find((v) => v.voiceURI === settings.ttsVoiceURI)?.name ?? "Mặc định");
async function askVoice() {
  const alert = await alertController.create({
    header: "Giọng đọc",
    inputs: [{ name: "Mặc định", voiceURI: "" }, ...voices.value].map((v) => ({
      type: "radio", label: v.name, value: v.voiceURI, checked: v.voiceURI === settings.ttsVoiceURI,
    })),
    buttons: [
      { text: "Huỷ", role: "cancel" },
      { text: "Chọn", handler: (uri: string) => void updateSetting("ttsVoiceURI", uri ?? "") },
    ],
  });
  await alert.present();
}

const lastBackup = computed(() =>
  settings.lastBackup
    ? `Lần cuối: ${new Date(settings.lastBackup).toLocaleString("vi-VN", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}`
    : "Chưa sao lưu lần nào",
);
async function backup() {
  const now = new Date();
  const file = new File([await exportUserData(getDb())], `nihongo-${now.toLocaleDateString("sv")}.json`, { type: "application/json" });
  // iPhone: app trên màn hình chính tải file không ổn định, bảng chia sẻ có "Lưu vào Tệp".
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // người dùng đóng bảng chia sẻ
      throw e;
    }
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
  await updateSetting("lastBackup", now.toISOString());
}

const picker = ref<HTMLInputElement>();
async function askRestore() {
  const file = picker.value!.files?.[0];
  if (!file) return;
  const text = await file.text();
  picker.value!.value = ""; // chọn lại đúng file đó vẫn nhận
  let tables: ReturnType<typeof parseBackup>;
  try {
    tables = parseBackup(text);
  } catch (e) {
    const alert = await alertController.create({ header: "Không đọc được file", message: (e as Error).message, buttons: ["Đóng"] });
    return alert.present();
  }
  const alert = await alertController.create({
    header: "Khôi phục từ file này?",
    message: `File có ${tables.cards.length} thẻ và ${tables.bookmarks.length} mục đã lưu. Toàn bộ lịch ôn, mục đã lưu, ghi chú và cài đặt hiện tại sẽ bị thay thế.`,
    buttons: [
      { text: "Huỷ", role: "cancel" },
      { text: "Khôi phục", role: "destructive", handler: () => void importUserData(getDb(), tables).then(() => location.reload()) },
    ],
  });
  await alert.present();
}

const qc = useQueryClient();
async function askReset() {
  const alert = await alertController.create({
    header: "Xoá toàn bộ tiến độ?",
    message: "Lịch ôn, chuỗi ngày học và mục đã lưu sẽ mất, không khôi phục được nếu chưa sao lưu. Ghi chú, cài đặt và từ điển vẫn giữ nguyên.",
    buttons: [
      { text: "Huỷ", role: "cancel" },
      { text: "Xoá tiến độ", role: "destructive", handler: () => void resetAllProgress(getDb()).then(() => qc.invalidateQueries()) },
    ],
  });
  await alert.present();
}
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/review" text="Hôm nay" /></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <h1>Cài đặt</h1>

      <h2 class="muted">Học mỗi ngày</h2>
      <div class="card list">
        <button type="button" class="press row" @click="askLevels">
          <span class="text">Cấp đang học<small class="muted">Học song song nhiều cấp</small></span>
          <span v-if="levels.length > 3" class="muted">{{ levels.length }} cấp</span>
          <span v-else-if="levels.length" class="chips"><span v-for="l in levels" :key="l" class="chip">{{ l }}</span></span>
          <span v-else class="muted">Chưa chọn</span>
          <Icon name="next" :size="16" class="muted" />
        </button>
        <div v-for="s in STEPPERS" :key="s.key" class="row">
          <span class="text">{{ s.label }}<small class="muted">{{ s.hint }}</small></span>
          <div class="step" role="group" :aria-label="s.label">
            <button type="button" aria-label="Giảm" :disabled="Number(settings[s.key]) <= s.min" @click="updateSetting(s.key, String(Math.max(s.min, Number(settings[s.key]) - s.step)))">−</button>
            <span aria-live="polite">{{ settings[s.key] }}</span>
            <button type="button" aria-label="Tăng" :disabled="Number(settings[s.key]) >= s.max" @click="updateSetting(s.key, String(Math.min(s.max, Number(settings[s.key]) + s.step)))">+</button>
          </div>
        </div>
        <div class="block">Chiều thẻ từ vựng<SegmentPicker v-model="direction" class="seg-in" label="Chiều thẻ từ vựng" :options="DIRECTIONS" /></div>
      </div>
      <p class="note muted">Khoảng {{ minutes }} phút học mới mỗi ngày, chưa tính thẻ ôn.</p>

      <h2 class="muted">Hiển thị</h2>
      <div class="card list">
        <div class="block">Giao diện<SegmentPicker v-model="theme" class="seg-in" label="Giao diện" :options="THEMES" /></div>
        <SwitchRow label="Furigana" hint="Cách đọc nhỏ phía trên chữ Hán" :on="!!settings.showFurigana" @toggle="updateSetting('showFurigana', $event ? '1' : '')" />
        <SwitchRow label="Nghĩa tiếng Anh" hint="Hiện kèm nghĩa tiếng Việt" :on="!!settings.showEnglish" @toggle="updateSetting('showEnglish', $event ? '1' : '')" />
        <div class="block">
          <div class="size">Cỡ chữ tiếng Nhật<span lang="ja" class="sample">日本語</span></div>
          <SegmentPicker v-model="size" class="seg-in" label="Cỡ chữ tiếng Nhật" :options="SIZES" />
        </div>
      </div>

      <h2 class="muted">Âm thanh</h2>
      <div class="card list">
        <SwitchRow label="Tự đọc khi lật thẻ" :on="!!settings.autoSpeak" @toggle="updateSetting('autoSpeak', $event ? '1' : '')" />
        <button type="button" class="press row" :disabled="!voices.length" @click="askVoice">
          <span class="text">Giọng đọc<small class="muted">{{ voices.length ? "Giọng tiếng Nhật có sẵn trên máy" : "Máy chưa có giọng tiếng Nhật" }}</small></span>
          <template v-if="voices.length"><span class="muted voice">{{ voiceName }}</span><Icon name="next" :size="16" class="muted" /></template>
        </button>
        <div class="block">Tốc độ đọc<SegmentPicker v-model="rate" class="seg-in" label="Tốc độ đọc" :options="RATES" /></div>
        <button type="button" class="press row test" @click="speak('毎朝顔を洗います')"><Icon name="speak" :size="20" />Nghe thử</button>
      </div>

      <h2 class="muted">Dữ liệu</h2>
      <div class="card list">
        <div class="row">
          <span class="text">Từ điển offline<small class="muted">Từ vựng, kanji, ngữ pháp N5–N1</small></span>
          <span class="muted">{{ Math.round(seed.bytes / 1e6) }} MB</span>
        </div>
        <button type="button" class="press row" @click="backup">
          <span class="text">Sao lưu tiến độ<small class="muted">{{ lastBackup }}</small><small class="muted">Không gồm bài đọc AI và API key</small></span><Icon name="next" :size="16" class="muted" />
        </button>
        <button type="button" class="press row" @click="picker!.click()">
          <span class="text">Khôi phục từ file sao lưu</span><Icon name="next" :size="16" class="muted" />
        </button>
      </div>
      <input ref="picker" type="file" accept=".json,application/json" hidden @change="askRestore" />
      <div class="card list reset"><button type="button" class="press row" @click="askReset">Xoá toàn bộ tiến độ học</button></div>

      <h2 class="muted">Thông tin</h2>
      <div class="card list">
        <RouterLink to="/review/settings/about" class="press row">
          <span class="text">Nguồn dữ liệu<small class="muted">JMdict, KANJIDIC2, KanjiVG</small></span><Icon name="next" :size="16" class="muted" />
        </RouterLink>
        <div class="row"><span class="text">Phiên bản</span><span class="muted">{{ version }}</span></div>
      </div>
    </ion-content>
  </ion-page>
</template>

<style scoped>
h1 { margin: 4px 0 0; font-size: 28px; line-height: 1.2; font-weight: 700; }
h2 { margin: 24px 4px 8px; font-size: 15px; font-weight: 600; }
.row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 16px; text-align: left; }
.row:disabled { cursor: default; background: none; }
.row > .muted { font-size: 15px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
small { font-size: 13px; line-height: 1.4; }
.block { padding: 12px 16px 14px; }
.seg-in { margin-top: 10px; background: var(--well); }
.chips { display: flex; gap: 4px; }
.chip { padding: 0 10px; border-radius: 8px; background: var(--acc-bg); color: var(--acc-fg); font-size: 14px; font-weight: 600; line-height: 28px; }
.step { flex: none; display: flex; align-items: center; border-radius: 10px; background: var(--well); }
.step button { width: 44px; height: 44px; font-size: 20px; line-height: 1; }
.step button:disabled { opacity: 0.35; }
.step span { min-width: 36px; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
.note { margin: 8px 4px 0; font-size: 13px; }
.size { display: flex; align-items: baseline; justify-content: space-between; }
.sample { font-size: calc(22px * var(--jp, 1)); line-height: 1.2; }
.voice { max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.test { color: var(--accent); font-weight: 600; }
.reset { margin-top: 12px; }
.reset .row { color: var(--danger); font-weight: 600; }
</style>
