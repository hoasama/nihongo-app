<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { useRoute, RouterLink } from "vue-router";
import { getDb } from "../../db/client";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import { useBack } from "../../shared/useBack";
import ExampleItem from "../../shared/ExampleItem.vue";
import NoteEditor from "../../shared/NoteEditor.vue";
import ConjugationTable from "./ConjugationTable.vue";
import SenseList from "./SenseList.vue";
import WordHeader from "./WordHeader.vue";
import WordKanji from "./WordKanji.vue";

const route = useRoute();
const { label: backLabel, goBack } = useBack({ path: "/", label: "Tra từ" });
const wordId = Number(route.params.id);
const { data, isLoading } = useQuery({
  queryKey: ["word", wordId],
  queryFn: () => getWordDetail(getDb(), wordId),
});
</script>

<template>
  <p v-if="isLoading" class="text-muted">Đang tải…</p>
  <p v-else-if="!data">
    Không tìm thấy từ.
    <RouterLink to="/" class="text-accent">← Quay lại</RouterLink>
  </p>
  <div v-else class="mx-auto max-w-2xl">
    <a href="#" class="text-sm text-accent" @click.prevent="goBack">← {{ backLabel }}</a>
    <WordHeader :word="data" class="mt-2" />

    <SenseList :senses="data.senses" show-pos />

    <ConjugationTable :word="data" />

    <WordKanji :word-id="data.id" />

    <div v-if="data.sentences.length > 0" class="mt-6">
      <h3 class="mb-2 n-label">Câu ví dụ</h3>
      <ul class="space-y-4">
        <ExampleItem
          v-for="s in data.sentences"
          :key="s.id"
          :jp="s.jp_text"
          :furigana="s.furigana"
          :translation="s.translation_en"
        />
      </ul>
    </div>

    <NoteEditor item-type="word" :item-id="data.id" />
  </div>
</template>
