<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { useRoute, useRouter, RouterLink } from "vue-router";
import { getDb } from "../../db/client";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import BookmarkButton from "../../shared/BookmarkButton.vue";
import NoteEditor from "../../shared/NoteEditor.vue";
import FuriganaText from "../../shared/FuriganaText.vue";
import LevelTag from "../../shared/LevelTag.vue";
import { formatPos } from "@nihongo/core/shared/pos";
import ConjugationTable from "./ConjugationTable.vue";

const route = useRoute();
const router = useRouter();
// Vào từ trang khác (vd chi tiết kanji) thì quay lại đúng trang đó; mở thẳng thì về Tra từ.
const back = window.history.state?.back as string | null;
const BACK_LABELS: [string, string][] = [
  ["/kanji", "Kanji"],
  ["/grammar", "Ngữ pháp"],
  ["/saved", "Đã lưu"],
  ["/read", "Luyện đọc"],
  ["/conjugation", "Chia thể"],
];
const backLabel =
  BACK_LABELS.find(([p]) => back?.startsWith(p))?.[1] ?? (back ? "Quay lại" : "Tra từ");
const goBack = () => (back ? router.back() : router.push("/"));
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
    <div class="mt-2 flex items-center gap-3">
      <h2 class="jp-write text-5xl leading-none">{{ data.headword }}</h2>
      <SpeakButton :text="data.headword" />
      <BookmarkButton item-type="word" :item-id="data.id" />
    </div>
    <p class="jp mt-3 text-xl text-accent">
      {{ data.reading_kana }}
    </p>
    <LevelTag :level="data.jlpt_level" class="ml-auto" />

    <ol class="mt-4 list-decimal space-y-1 pl-5 text-lg">
      <li v-for="(s, i) in data.senses" :key="i">
        <span
          v-if="formatPos(s.part_of_speech)"
          class="mr-2 text-xs text-muted"
          >{{ formatPos(s.part_of_speech) }}</span
        >
        <span>{{ s.gloss_vi || s.gloss_en }}</span>
        <span v-if="s.gloss_vi && s.gloss_en" class="ml-2 text-base text-muted"
          >({{ s.gloss_en }})</span
        >
      </li>
    </ol>

    <ConjugationTable :word="data" />

    <div v-if="data.sentences.length > 0" class="mt-6">
      <h3 class="mb-2 n-label">Câu ví dụ</h3>
      <ul class="space-y-2">
        <li
          v-for="s in data.sentences"
          :key="s.id"
          class="flex items-start gap-2"
        >
          <SpeakButton :text="s.jp_text" />
          <div>
            <p class="jp text-lg leading-relaxed">
              <FuriganaText v-if="s.furigana" :text="s.furigana" />
              <template v-else>{{ s.jp_text }}</template>
            </p>
            <p v-if="s.translation_en" class="text-sm text-muted">
              {{ s.translation_en }}
            </p>
          </div>
        </li>
      </ul>
    </div>

    <NoteEditor item-type="word" :item-id="data.id" />
  </div>
</template>
