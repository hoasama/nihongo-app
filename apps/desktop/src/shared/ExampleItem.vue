<script setup lang="ts">
// Một câu ví dụ: nút loa thẳng hàng với câu tiếng Nhật, nghĩa ngay bên dưới.
import FuriganaText from "./FuriganaText.vue";
import SpeakButton from "./tts/SpeakButton.vue";

defineProps<{ jp: string; furigana?: string | null; translation?: string | null }>();
</script>

<template>
  <!-- -ml-1.5: bù phần đệm của nút để hình loa thẳng lề với nhãn mục -->
  <li class="-ml-1.5 flex items-baseline gap-2">
    <SpeakButton :text="jp" class="translate-y-[3px]" />
    <div class="min-w-0">
      <p class="jp mb-0.5 text-lg leading-relaxed"><FuriganaText :text="furigana || jp" /></p>
      <p v-if="translation" class="mb-0 text-sm text-muted">{{ translation }}</p>
    </div>
  </li>
</template>
