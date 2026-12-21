<script setup lang="ts">
// Bảng chia động từ / tính từ của một từ; không render gì nếu từ không chia được.
// Tên thể link sang trang Chia thể (quy tắc + luyện tập).
import { computed } from "vue";
import { RouterLink } from "vue-router";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import LevelTag from "../../shared/LevelTag.vue";
import { conjugate } from "@nihongo/core/conjugation/conjugate";
import type { WordDetail } from "@nihongo/core/shared/types";

const props = defineProps<{ word: Pick<WordDetail, "headword" | "reading_kana" | "senses" | "noun_nai"> }>();
const conj = computed(() =>
  conjugate(props.word.headword, props.word.reading_kana, props.word.senses.map((s) => s.part_of_speech), !!props.word.noun_nai),
);
</script>

<template>
  <!-- key: sang từ khác thì về lại trạng thái mặc định (động từ thu gọn vì bảng dài) -->
  <details v-if="conj" :key="`${word.headword}|${word.reading_kana}`" :open="conj.kind !== 'verb'" class="mt-6">
    <summary class="cursor-pointer n-label">
      {{ conj.title }}
      <span v-if="conj.group" class="ml-1">· {{ conj.group }}</span>
    </summary>
    <table class="mt-2 w-full text-sm">
      <tbody>
        <tr v-for="f in conj.forms" :key="f.id" class="border-b border-line">
          <td class="w-14 py-1.5"><LevelTag :level="f.level" /></td>
          <td class="w-44 py-1.5 pr-3">
            <RouterLink
              :to="{ path: '/conjugation', query: { kind: conj.kind, form: f.id } }"
              class="text-muted hover:text-accent"
              title="Xem cách chia và luyện tập"
              >{{ f.name }}</RouterLink
            >
          </td>
          <td class="jp py-1.5 text-base">{{ f.w }}</td>
          <td class="jp py-1.5 text-muted">{{ f.w !== f.k ? f.k : "" }}</td>
          <td class="w-8 py-1"><SpeakButton :text="f.k" /></td>
        </tr>
      </tbody>
    </table>
  </details>
</template>
