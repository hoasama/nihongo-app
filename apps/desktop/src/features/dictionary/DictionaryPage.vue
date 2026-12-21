<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { getDb } from "../../db/client";
import {
  searchWords,
  listWords,
  listBookmarkedWords,
  getWordDetail,
} from "@nihongo/core/db/words.repo";
import type { WordSummary } from "@nihongo/core/shared/types";
import { WORD_TYPES, type WordType } from "@nihongo/core/shared/pos";
import { useDebounce } from "../../shared/useDebounce";
import ExampleItem from "../../shared/ExampleItem.vue";
import NoteEditor from "../../shared/NoteEditor.vue";
import LevelTag from "../../shared/LevelTag.vue";
import ConjugationTable from "./ConjugationTable.vue";
import SenseList from "./SenseList.vue";
import WordHeader from "./WordHeader.vue";
import WordKanji from "./WordKanji.vue";

type Filter = "all" | "N5" | "N4" | "N3" | "N2" | "N1" | "fav";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "N5", label: "N5" },
  { value: "N4", label: "N4" },
  { value: "N3", label: "N3" },
  { value: "N2", label: "N2" },
  { value: "N1", label: "N1" },
  { value: "fav", label: "★ Yêu thích" },
];
const typeOptions = WORD_TYPES.map((t) => ({ label: t.label, value: t.v }));

// Nhớ trong mục lịch sử của trang này, để từ trang khác (vd chi tiết kanji) quay lại vẫn đúng từ đang xem.
interface Saved {
  query: string;
  filter: Filter;
  wordType: WordType;
  selectedId: number | null;
}
const saved = window.history.state?.dictionary as Saved | undefined;
const query = ref(saved?.query ?? "");
const filter = ref<Filter>(saved?.filter ?? "all");
const wordType = ref<WordType>(saved?.wordType ?? "all");
const selectedId = ref<number | null>(saved?.selectedId ?? null);
watch([query, filter, wordType, selectedId], () => {
  const dictionary: Saved = {
    query: query.value,
    filter: filter.value,
    wordType: wordType.value,
    selectedId: selectedId.value,
  };
  window.history.replaceState({ ...window.history.state, dictionary }, "");
});

const q = useDebounce(
  computed(() => query.value.trim()),
  250,
);

const { data: list } = useQuery({
  queryKey: ["word-list", q, filter, wordType],
  queryFn: async () => {
    const db = getDb();
    const level =
      filter.value === "all" || filter.value === "fav"
        ? undefined
        : filter.value;
    const t = wordType.value;
    if (filter.value === "fav") {
      const favs = await listBookmarkedWords(db, t);
      const kw = q.value.toLowerCase();
      if (!kw) return favs;
      return favs.filter(
        (w) =>
          w.headword.includes(q.value) ||
          w.reading_kana.includes(q.value) ||
          (w.gloss ?? "").toLowerCase().includes(kw),
      );
    }
    if (q.value.length > 0) return searchWords(db, q.value, level, t);
    return listWords(db, level, t);
  },
});

watch(
  list,
  (items: WordSummary[] | undefined) => {
    if (!items) return;
    if (!items.some((w) => w.id === selectedId.value))
      selectedId.value = items[0]?.id ?? null;
  },
  { immediate: true },
);

// Quay lại trang: cuộn danh sách tới từ đang chọn (một lần, khi danh sách vừa hiện).
const listEl = ref<HTMLElement | null>(null);
if (saved) {
  const stop = watch(
    [list, listEl],
    ([items, el]) => {
      if (!items || !el) return;
      el.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
      stop();
    },
    { flush: "post" },
  );
}

const { data: detail } = useQuery({
  queryKey: ["word", selectedId],
  queryFn: () => getWordDetail(getDb(), selectedId.value as number),
  enabled: computed(() => selectedId.value != null),
});

const count = computed(() => list.value?.length ?? 0);
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="mb-4 shrink-0">
      <h2 class="mb-3 text-2xl font-bold">Tra từ vựng</h2>
      <div class="flex flex-wrap items-center gap-3">
        <a-input
          v-model:value="query"
          allow-clear
          placeholder="Nhập kanji, kana, romaji (taberu) hoặc tiếng Việt (ăn)…"
          style="width: 320px"
        />
        <a-select v-model:value="filter" :options="FILTERS" class="w-36" />
        <a-select
          v-model:value="wordType"
          :options="typeOptions"
          style="width: 170px"
        />
        <span class="text-sm text-muted">{{ count }} từ</span>
      </div>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-[320px_1fr] gap-4">
      <!-- Cột trái: danh sách chọn từ -->
      <ul ref="listEl" class="n-card space-y-0.5 overflow-y-auto p-1.5">
        <li v-if="count === 0" class="p-6 text-center text-sm text-muted">
          {{
            filter === "fav"
              ? "Chưa có từ yêu thích. Bấm nút Lưu ở phần chi tiết từ."
              : "Không tìm thấy từ phù hợp."
          }}
        </li>
        <li v-for="w in list" :key="w.id">
          <button
            type="button"
            :aria-current="selectedId === w.id"
            @click="selectedId = w.id"
            :class="[
              'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors',
              selectedId === w.id ? 'bg-accent-soft' : 'hover:bg-accent-soft/60',
            ]"
          >
            <span class="min-w-0">
              <span class="jp block truncate text-lg font-semibold">{{
                w.headword
              }}</span>
              <span class="jp block truncate text-sm text-muted">{{
                w.reading_kana
              }}</span>
            </span>
            <span
              v-if="w.gloss"
              class="ml-auto max-w-[45%] truncate text-right text-sm text-muted"
              >{{ w.gloss }}</span
            >
            <LevelTag
              :level="w.jlpt_level"
              :class="{ 'ml-auto': !w.gloss }"
              class="shrink-0"
            />
          </button>
        </li>
      </ul>

      <!-- Cột phải: chi tiết từ đang chọn -->
      <div class="n-card overflow-y-auto p-7">
        <template v-if="detail">
          <WordHeader :word="detail" />

          <SenseList :senses="detail.senses" />

          <ConjugationTable :word="detail" />

          <WordKanji :word-id="detail.id" />

          <div v-if="detail.sentences.length > 0" class="mt-6">
            <h3
              class="mb-2 n-label"
            >
              Câu ví dụ
            </h3>
            <ul class="space-y-4">
              <ExampleItem
                v-for="s in detail.sentences"
                :key="s.id"
                :jp="s.jp_text"
                :furigana="s.furigana"
                :translation="s.translation_en"
              />
            </ul>
          </div>

          <NoteEditor item-type="word" :item-id="detail.id" />
        </template>
        <p v-else class="text-muted">Chọn một từ ở danh sách bên trái.</p>
      </div>
    </div>
  </div>
</template>
