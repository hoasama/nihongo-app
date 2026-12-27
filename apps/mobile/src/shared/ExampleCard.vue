<script setup lang="ts">
import FuriganaText from "./FuriganaText.vue";
import SpeakButton from "./SpeakButton.vue";

defineProps<{ jp: string; furigana?: string | null; translation?: string | null; english?: boolean; highlight?: string[] }>();
</script>

<template>
  <div class="card example">
    <div class="text">
      <FuriganaText :text="furigana || jp" :highlight="highlight" />
      <div :lang="english ? 'en' : undefined" class="tr">{{ translation }}</div>
    </div>
    <SpeakButton class="muted" :text="jp" label="Nghe câu ví dụ" />
  </div>
</template>

<style scoped>
.example { display: flex; align-items: flex-start; gap: 4px; padding: 10px 4px 12px 16px; }
.text { flex: 1; min-width: 0; }
.tr { font-size: 15px; color: var(--text2); }
</style>
