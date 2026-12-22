<script setup lang="ts">
// Một câu ví dụ: câu tiếng Nhật, nghĩa ngay bên dưới, nút loa ở mép phải.
import FuriganaText from "./FuriganaText.vue";
import SpeakButton from "./tts/SpeakButton.vue";

defineProps<{
  jp: string;
  furigana?: string | null;
  translation?: string | null;
  highlight?: string[];
  /** class thêm cho dòng nghĩa (vd che nghĩa ở Đã lưu) */
  translationClass?: string;
}>();
</script>

<template>
  <li class="flex items-center gap-4">
    <div class="min-w-0 flex-1">
      <p class="jp mb-0.5 text-lg leading-relaxed"><FuriganaText :text="furigana || jp" :highlight="highlight" /></p>
      <p v-if="translation" :class="['text-sm text-muted', translationClass]">{{ translation }}</p>
    </div>
    <SpeakButton :text="jp" />
  </li>
</template>
