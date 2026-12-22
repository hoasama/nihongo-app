<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { getDb } from "../../db/client";
import {
  LIST_LIMIT,
  SEARCH_LIMIT,
  searchWords,
  listWords,
  listBookmarkedWords,
  getWordDetail,
} from "@nihongo/core/db/words.repo";
import type { WordSummary } from "@nihongo/core/shared/types";
import { WORD_TYPES, type WordType } from "@nihongo/core/shared/pos";
import { useDebounce } from "../../shared/useDebounce";
import { useHistoryState } from "../../shared/useHistoryState";
import { useScrollToCurrent } from "../../shared/useScrollToCurrent";
import LevelTag from "../../shared/LevelTag.vue";
import WordContent from "./WordContent.vue";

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

const query = ref("");
const filter = ref<Filter>("all");
const wordType = ref<WordType>("all");
const selectedId = ref<number | null>(null);
// Từ trang khác (vd chi tiết kanji) quay lại vẫn đúng từ đang xem.
useHistoryState("dictionary", { query, filter, wordType, selectedId });

const q = useDebounce(
  computed(() => query.value.trim()),
  250,
);

const level = computed(() =>
  filter.value === "all" || filter.value === "fav" ? undefined : filter.value,
);
const { data: list, isError, isPlaceholderData } = useQuery({
  queryKey: ["word-list", q, filter, wordType],
  queryFn: async () => {
    const db = getDb();
    const t = wordType.value;
    if (filter.value === "fav") return listBookmarkedWords(db, t, q.value);
    if (q.value.length > 0) return searchWords(db, q.value, level.value, t);
    // Chọn cấp thì hiện đủ từ của cấp đó (nhiều nhất là N1, khoảng 3.000 từ).
    return listWords(db, level.value, t, level.value ? 5000 : LIST_LIMIT);
  },
  // Đang tìm thì giữ kết quả cũ, khỏi nháy "Không tìm thấy".
  placeholderData: keepPreviousData,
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

const listEl = ref<HTMLElement | null>(null);
useScrollToCurrent(listEl, list);

const { data: detail } = useQuery({
  queryKey: ["word", selectedId],
  queryFn: () => getWordDetail(getDb(), selectedId.value as number),
  enabled: computed(() => selectedId.value != null),
});

// Dựng cả 3.000 dòng N1 một lúc làm app đứng nhiều giây → dựng dần khi cuộn (luôn gồm từ đang chọn).
// shortcut: quay lại một từ ở cuối N1 phải dựng lại cả danh sách (~2 giây), cần nhanh hơn thì dùng danh sách ảo.
const shown = ref(LIST_LIMIT);
const rows = computed(() => {
  const items = list.value ?? [];
  const i = items.findIndex((w) => w.id === selectedId.value);
  return items.slice(0, Math.max(shown.value, i + 1));
});
function onListScroll(e: Event) {
  const el = e.target as HTMLElement;
  if (rows.value.length < (list.value?.length ?? 0) && el.scrollHeight - el.scrollTop - el.clientHeight < 1000)
    shown.value = rows.value.length + 100;
}

// Đổi điều kiện tìm: xem kết quả từ đầu danh sách.
watch([q, filter, wordType], () => {
  shown.value = LIST_LIMIT;
  listEl.value?.scrollTo({ top: 0 });
});

const countLabel = computed(() => {
  if (!list.value) return "";
  const n = list.value.length;
  const capped =
    filter.value !== "fav" && (q.value ? n === SEARCH_LIMIT : !level.value && n === LIST_LIMIT);
  return capped ? `${n} từ đầu` : `${n} từ`;
});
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
        <span class="text-sm text-muted">{{ countLabel }}</span>
      </div>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-[320px_1fr] gap-4">
      <!-- Cột trái: danh sách chọn từ -->
      <ul ref="listEl" class="n-card space-y-0.5 overflow-y-auto p-1.5" @scroll.passive="onListScroll">
        <li v-if="isError" class="p-6 text-center text-sm text-muted">Không đọc được dữ liệu.</li>
        <li
          v-else-if="list?.length === 0 && !isPlaceholderData"
          class="p-6 text-center text-sm text-muted"
        >
          {{
            filter === "fav" && !q
              ? "Chưa có từ yêu thích. Bấm nút Lưu ở phần chi tiết từ."
              : "Không tìm thấy từ phù hợp."
          }}
        </li>
        <li v-for="w in rows" :key="w.id">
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

      <!-- Cột phải; key: đổi từ thì cuộn về đầu -->
      <div :key="selectedId ?? 0" class="n-card overflow-y-auto p-7 [scrollbar-gutter:stable]">
        <WordContent v-if="detail" :word="detail" />
        <p v-else class="text-muted">Chọn một từ ở danh sách bên trái.</p>
      </div>
    </div>
  </div>
</template>
