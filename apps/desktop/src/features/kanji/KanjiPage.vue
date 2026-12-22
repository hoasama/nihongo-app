<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { RouterLink } from "vue-router";
import { getDb } from "../../db/client";
import { listByLevel, searchKanji } from "@nihongo/core/db/kanji.repo";
import { useDebounce } from "../../shared/useDebounce";
import { useHistoryState } from "../../shared/useHistoryState";
import { useScrollToCurrent } from "../../shared/useScrollToCurrent";

const LEVELS = ["N5", "N4", "N3", "N2", "N1"].map((v) => ({ value: v, label: v }));
const level = ref("N5");
const query = ref("");
const openedId = ref<number | null>(null); // kanji vừa bấm mở
useHistoryState("kanji", { level, query, openedId });
const q = useDebounce(
  computed(() => query.value.trim()),
  250,
);
const searching = computed(() => q.value.length > 0);

const { data } = useQuery({
  queryKey: ["kanji", q, level],
  queryFn: () =>
    searching.value ? searchKanji(getDb(), q.value) : listByLevel(getDb(), level.value),
});

const gridEl = ref<HTMLElement | null>(null);
useScrollToCurrent(gridEl, data);

// Đổi cấp hoặc từ khoá: xem từ đầu danh sách (header ghim nên đổi được cả khi đang cuộn).
watch([q, level], () => gridEl.value?.closest(".ant-layout-content")?.scrollTo({ top: 0 }));
</script>

<template>
  <div>
    <header class="n-page-head">
      <h2 class="mb-3 text-2xl font-bold">Kanji</h2>
      <div class="flex flex-wrap items-center gap-3">
        <a-input
          v-model:value="query"
          allow-clear
          placeholder="Tìm kanji, âm Hán-Việt hoặc nghĩa (vd: 日, học, water)…"
          style="width: 320px"
        />
        <a-segmented v-model:value="level" :options="LEVELS" :disabled="searching" />
      </div>
    </header>

    <p v-if="data && data.length === 0" class="text-muted">
      Không có kanji phù hợp.
    </p>

    <div
      ref="gridEl"
      class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2"
    >
      <RouterLink
        v-for="k in data"
        :key="k.id"
        :to="`/kanji/${k.id}`"
        :aria-current="openedId === k.id"
        @click="openedId = k.id"
        class="n-card flex flex-col items-center p-2 hover:border-accent"
      >
        <span class="jp-write text-3xl">{{ k.literal }}</span>
        <span v-if="k.han_viet" class="mt-1 line-clamp-1 text-center text-xs font-semibold uppercase">
          {{ k.han_viet }}
        </span>
        <span class="line-clamp-1 text-center text-xs text-muted">
          {{ k.meaning_vi || k.meaning_en }}
        </span>
      </RouterLink>
    </div>
  </div>
</template>
