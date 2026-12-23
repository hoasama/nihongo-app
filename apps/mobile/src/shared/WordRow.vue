<script setup lang="ts">
// Nội dung một dòng trong danh sách từ / kanji / ngữ pháp.
import { computed } from "vue";

const props = defineProps<{
  headword: string;
  reading?: string | null;
  meaning?: string | null;
  /** nghĩa đang là tiếng Anh vì chưa có tiếng Việt */
  english?: boolean;
  hanViet?: string | null;
  level?: string | null;
  /** che nghĩa để tự nhớ */
  hidden?: boolean;
}>();
const size = computed(() => (props.headword.length <= 2 ? "28px" : "22px"));
</script>

<template>
  <!-- Từ 5 chữ trở lên: cách đọc cạnh từ (thiếu chỗ thì xuống hàng), nghĩa một dòng bên dưới; từ toàn kana thì không lặp lại cách đọc. -->
  <span class="row">
    <span class="body" :class="{ long: headword.length >= 5 }">
      <span class="word" lang="ja" :style="{ fontSize: size }">{{ headword }}</span>
      <span class="info">
        <span v-if="(reading && reading !== headword) || hanViet" class="reading">
          <span v-if="reading !== headword" lang="ja">{{ reading }}</span> {{ hanViet }}
        </span>
        <span v-if="hidden" class="muted">Chạm để xem nghĩa</span>
        <span v-else class="clamp meaning" :class="{ en: english }" :lang="english ? 'en' : undefined">{{ meaning }}</span>
      </span>
    </span>
    <span v-if="level" class="tag level">{{ level }}</span>
  </span>
</template>

<style scoped>
.row { display: flex; align-items: flex-start; gap: 14px; width: 100%; min-height: 52px; padding: 12px 16px; text-align: left; }
.body { flex: 1; min-width: 0; display: flex; align-items: flex-start; gap: 14px; }
.body.long { flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.word { flex: none; max-width: 100%; min-width: 44px; line-height: 1.25; font-weight: 500; color: var(--accent); overflow-wrap: anywhere; }
.info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.reading { font-size: 14px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meaning { font-weight: 500; }
.meaning.en { font-weight: 400; color: var(--muted); }
.long .info { display: contents; }
.long .reading { max-width: 100%; }
.long .meaning, .long .muted { flex: 0 0 100%; -webkit-line-clamp: 1; }
.tag { margin-top: 4px; font-size: 12px; }
</style>
