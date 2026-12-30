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
const size = computed(() => (props.headword.length <= 2 ? 28 : 22));
</script>

<template>
  <!-- Từ dài cắt một dòng, trang chi tiết có đủ. Cách đọc cạnh từ (thiếu chỗ thì xuống hàng), nghĩa một dòng bên dưới; từ toàn kana thì không lặp lại cách đọc. -->
  <span class="row">
    <span class="body">
      <span class="word" lang="ja" :style="{ fontSize: `calc(${size}px * var(--jp, 1))` }">{{ headword }}</span>
      <span v-if="(reading && reading !== headword) || hanViet" class="reading">
        <span v-if="reading !== headword" lang="ja">{{ reading }}</span> {{ hanViet }}
      </span>
      <span v-if="hidden" class="muted">Chạm để xem nghĩa</span>
      <span v-else class="clamp meaning" :class="{ en: english }" :lang="english ? 'en' : undefined">{{ meaning }}</span>
    </span>
    <span v-if="level" class="tag level">{{ level }}</span>
  </span>
</template>

<style scoped>
.row { display: flex; align-items: flex-start; gap: 14px; width: 100%; min-height: 52px; padding: 12px 16px; text-align: left; }
.body { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.word { flex: none; max-width: 100%; line-height: 1.25; font-weight: 500; color: var(--accent); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.reading { max-width: 100%; font-size: 14px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meaning, .muted { flex: 0 0 100%; }
.meaning { font-weight: 500; -webkit-line-clamp: 1; }
.meaning.en { font-weight: 400; color: var(--muted); }
.tag { margin-top: 4px; font-size: 12px; }
</style>
