<script setup lang="ts">
// Tạo bài đọc bằng AI, dùng API key của người học (lưu trên máy này).
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillLeave, useIonRouter } from "@ionic/vue";
import { PROVIDERS, SUGGESTED_MODELS, getLlmConfig, keyPageOf, setLlmConfig, type Provider } from "@nihongo/core/reading/generate";
import type { ReadingLevel } from "@nihongo/core/reading/readings";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS } from "../shared/constants";
import { genError, generate, genLoading } from "../shared/generated";

const GEN_LEVELS = LEVELS.slice(0, 3) as { value: ReadingLevel; label: string }[];
const level = ref<ReadingLevel>("N5");
const topic = ref("");
const llm = ref(getLlmConfig());
const needSetup = !llm.value.key; // lần đầu thì mở sẵn phần cài đặt
const keyPage = computed(() => keyPageOf(llm.value));

function switchProvider(e: Event) {
  llm.value = getLlmConfig((e.target as HTMLSelectElement).value as Provider);
  setLlmConfig(llm.value);
}

onIonViewWillLeave(() => (genError.value = "")); // đã xem lỗi rồi thì danh sách không báo lại

const { currentRoute } = useRouter();
const ionRouter = useIonRouter();
async function submit() {
  setLlmConfig(llm.value);
  const id = await generate(level.value, topic.value);
  if (!id) return;
  topic.value = "";
  // Người học đã sang màn khác thì không kéo về; bài mới nằm đầu danh sách.
  if (currentRoute.value.path === "/learn/reading/new") ionRouter.navigate(`/learn/reading/${id}`, "forward", "replace");
}
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/learn/reading" text="Luyện đọc" /></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <h1>Tạo bài đọc</h1>
      <p class="muted intro">AI viết một bài ngắn theo chủ đề, đúng trình độ, có furigana và bản dịch.</p>
      <form @submit.prevent="submit">
        <SegmentPicker v-model="level" label="Trình độ" :options="GEN_LEVELS" />
        <label>
          <span>Chủ đề</span>
          <!-- Không dùng v-model: nó bỏ qua chữ bàn phím đang gõ dở, nút Tạo bài sẽ bị khoá -->
          <input
            :value="topic"
            aria-label="Chủ đề"
            placeholder="Đi chợ, lễ hội mùa hè…"
            autocomplete="off"
            enterkeyhint="go"
            @input="topic = ($event.target as HTMLInputElement).value"
          />
        </label>
        <button type="submit" class="main-btn" :disabled="genLoading || !topic.trim()">{{ genLoading ? "Đang tạo…" : "Tạo bài" }}</button>
        <p v-if="genLoading" role="status" class="muted">Có thể mất hơn một phút. Hãy để app mở, đừng khoá máy.</p>
        <p v-if="genError" role="alert" class="error">{{ genError }}</p>

        <details :open="needSetup">
          <summary>Cài đặt AI</summary>
          <div class="fields" @change="setLlmConfig(llm)">
            <label>
              <span>Nhà cung cấp</span>
              <select :value="llm.provider" @change.stop="switchProvider">
                <option v-for="p in PROVIDERS" :key="p.value" :value="p.value">{{ p.label }}</option>
              </select>
            </label>
            <label v-if="llm.provider === 'openai'">
              <span>Địa chỉ API (Base URL)</span>
              <input v-model="llm.baseUrl" type="url" autocapitalize="off" autocorrect="off" spellcheck="false" />
            </label>
            <label>
              <span>API key</span>
              <input v-model="llm.key" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
            </label>
            <a v-if="keyPage" :href="keyPage" target="_blank" rel="noopener noreferrer" class="more link">Lấy key ở đây</a>
            <label>
              <span>Model</span>
              <input v-model="llm.model" list="llm-models" placeholder="Tên model" autocapitalize="off" autocorrect="off" spellcheck="false" />
            </label>
            <datalist id="llm-models"><option v-for="m in SUGGESTED_MODELS[llm.provider]" :key="m" :value="m" /></datalist>
            <p class="muted">
              <template v-if="llm.provider === 'gemini'">Gemini có gói miễn phí. </template>Key chỉ lưu trên máy này và chỉ gửi tới nhà cung cấp đã chọn.
            </p>
          </div>
        </details>
      </form>
    </ion-content>
  </ion-page>
</template>

<style scoped>
ion-content { --padding-top: 8px; }
h1 { margin: 0; font-size: 28px; line-height: 1.25; font-weight: 700; }
.intro { margin: 8px 0 16px; }
form, .fields { display: flex; flex-direction: column; gap: 16px; }
label span { display: block; margin-bottom: 6px; font-size: 15px; font-weight: 500; }
/* 16px trở lên thì iPhone không tự phóng to trang khi gõ */
input, select { display: block; width: 100%; height: 48px; padding: 0 14px; border: 1px solid var(--line2); border-radius: 12px; background: var(--panel); color: var(--text); font: inherit; font-size: 16px; }
input::placeholder { color: var(--muted); opacity: 1; }
p { margin: 0; font-size: 15px; }
.error { color: var(--danger); overflow-wrap: anywhere; user-select: text; }
summary { min-height: 44px; line-height: 44px; font-weight: 600; }
.link { align-self: flex-start; margin: -12px 0; line-height: 44px; }
</style>
