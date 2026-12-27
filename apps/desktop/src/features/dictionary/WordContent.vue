<script setup lang="ts">
// Toàn bộ nội dung chi tiết của một từ, dùng ở cột phải trang Tra từ và trang /word/:id.
import type { WordDetail } from "@nihongo/core/shared/types";
import ExampleItem from "../../shared/ExampleItem.vue";
import NoteEditor from "../../shared/NoteEditor.vue";
import ConjugationTable from "./ConjugationTable.vue";
import SenseList from "./SenseList.vue";
import WordHeader from "./WordHeader.vue";
import WordKanji from "./WordKanji.vue";

defineProps<{ word: WordDetail; showPos?: boolean }>();
</script>

<template>
  <div>
    <WordHeader :word="word" />
    <SenseList :senses="word.senses" :show-pos="showPos" />
    <ConjugationTable :word="word" />
    <WordKanji :word-id="word.id" />

    <div v-if="word.sentences.length > 0" class="mt-6">
      <h3 class="mb-2 n-label">Câu ví dụ</h3>
      <ul class="space-y-4">
        <ExampleItem
          v-for="s in word.sentences"
          :key="s.id"
          :jp="s.jp_text"
          :furigana="s.furigana"
          :translation="s.translation_vi ?? s.translation_en"
        />
      </ul>
    </div>

    <NoteEditor item-type="word" :item-id="word.id" />
  </div>
</template>
