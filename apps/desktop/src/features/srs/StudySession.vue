<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { useStudyQueue } from "./useStudyQueue";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import ExampleItem from "../../shared/ExampleItem.vue";
import { useSpeak } from "@nihongo/core/shared/useSpeak";
import { useSettings } from "../../shared/settingsStore";

const route = useRoute();
const deckId = Number(route.params.deckId);
const { current, done, loading, failed, remaining, left, revealed, reveal, grade, start } =
  useStudyQueue(deckId);

const { speak } = useSpeak();
const settings = useSettings();

// Từ vựng đọc theo kana (辛い: からい / つらい); kanji có nhiều âm nên đọc chính chữ đó.
const spoken = computed(() => {
  const c = current.value?.content;
  return (c?.itemType === "word" && c.reading) || c?.japanese || "";
});

// Khi lật thẻ, đọc từ tiếng Nhật luôn
watch(revealed, (on) => {
  if (on && spoken.value)
    speak(spoken.value, {
      rate: settings.ttsRate,
      voiceURI: settings.ttsVoiceURI || undefined,
    });
});

function onKey(e: KeyboardEvent) {
  if (done.value || loading.value) return;
  if (!revealed.value && (e.key === " " || e.key === "Enter")) {
    e.preventDefault();
    reveal();
    return;
  }
  if (revealed.value) {
    const map: Record<string, "again" | "hard" | "good" | "easy"> = {
      "1": "again",
      "2": "hard",
      "3": "good",
      "4": "easy",
    };
    if (map[e.key]) void grade(map[e.key]);
  }
}
onMounted(() => window.addEventListener("keydown", onKey));
onUnmounted(() => window.removeEventListener("keydown", onKey));

// Pastel của palette, chữ đậm; giống nhau ở light và dark (như badge cấp JLPT).
const GRADES = [
  { rating: "again", label: "Lại (1)", cls: "bg-[#ffc8dd] text-[#6b1f3d] hover:bg-[#ffb3cf]" },
  { rating: "hard", label: "Khó (2)", cls: "bg-[#ffd9b8] text-[#6b3a12] hover:bg-[#ffcb9e]" },
  { rating: "good", label: "Tốt (3)", cls: "bg-[#c6edea] text-[#0c6170] hover:bg-[#b4e6e2]" },
  { rating: "easy", label: "Dễ (4)", cls: "bg-[#cdb4db] text-[#3f2a52] hover:bg-[#c1a3d2]" },
] as const;
</script>

<template>
  <div class="mx-auto max-w-[560px]">
    <p v-if="loading" class="text-muted">Đang tải…</p>

    <p v-else-if="failed" class="text-muted">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>

    <div v-else-if="done" class="text-center">
      <template v-if="left">
        <p class="mb-4 text-lg">Xong lượt này! Còn {{ left }} thẻ cần ôn.</p>
        <p class="mb-4"><a-button type="primary" size="large" @click="start">Ôn tiếp</a-button></p>
      </template>
      <p v-else class="mb-4 text-lg">Xong! Hôm nay không còn thẻ 🎉</p>
      <RouterLink to="/review" class="text-accent">← Về bộ thẻ</RouterLink>
    </div>

    <div v-else-if="current" class="text-center">
      <p class="mb-4 text-sm text-muted tabular-nums">Còn lại: {{ remaining }}</p>

      <div
        class="flash-card mb-6"
        :class="{ 'cursor-pointer': !revealed }"
        @click="!revealed && reveal()"
      >
        <template v-if="current.content.direction === 'recognition'">
          <div class="flex items-center justify-center gap-3">
            <span class="jp-write jp-big">{{ current.content.japanese }}</span>
            <SpeakButton :text="spoken" @click.stop />
          </div>
        </template>
        <template v-else>
          <span class="text-3xl font-semibold">{{ current.content.meaning }}</span>
        </template>

        <div v-if="revealed" class="mt-6 border-t border-line pt-4">
          <div v-if="current.content.direction === 'production'" class="flex items-center justify-center gap-3">
            <span class="jp-write jp-big">{{ current.content.japanese }}</span>
            <SpeakButton :text="spoken" />
          </div>
          <p v-if="current.content.reading" class="jp mt-2 text-xl text-accent">
            {{ current.content.reading }}
          </p>
          <p v-if="current.content.direction === 'recognition'" class="mt-1 text-lg">
            {{ current.content.meaning }}
          </p>
          <p v-if="current.content.strokeCount" class="mt-1 text-sm text-muted">
            {{ current.content.strokeCount }} nét
          </p>
          <ul v-if="current.content.exampleJp" class="mt-4 text-left">
            <ExampleItem
              :jp="current.content.exampleJp"
              :furigana="current.content.exampleFurigana"
              :translation="current.content.exampleVi ?? current.content.exampleEn"
            />
          </ul>
        </div>
      </div>

      <a-button v-if="!revealed" type="primary" size="large" @click="reveal">
        Hiện đáp án (Space)
      </a-button>
      <div v-else class="flex justify-center gap-2">
        <button
          v-for="g in GRADES"
          :key="g.rating"
          type="button"
          @click="grade(g.rating)"
          :class="['rounded-xl px-5 py-2 text-sm font-medium transition-colors', g.cls]"
        >
          {{ g.label }}
        </button>
      </div>
    </div>
  </div>
</template>
