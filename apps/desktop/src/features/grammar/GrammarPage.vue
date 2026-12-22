<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { getDb } from "../../db/client";
import { listGrammar, getGrammarDetail } from "@nihongo/core/db/grammar.repo";
import type { GrammarSummary } from "@nihongo/core/shared/types";
import GrammarContent from "./GrammarContent.vue";

const LEVELS = ["N5", "N4", "N3", "N2", "N1"].map((v) => ({ value: v, label: v }));
const level = ref("N5");
const query = ref("");
const selectedId = ref<number | null>(null);

const { data: all } = useQuery({
  queryKey: ["grammar", level],
  queryFn: () => listGrammar(getDb(), level.value),
});

const items = computed<GrammarSummary[]>(() => {
  const kw = query.value.trim().toLowerCase();
  const base = all.value ?? [];
  if (!kw) return base;
  return base.filter(
    (g) =>
      g.title.toLowerCase().includes(kw) ||
      (g.structure ?? "").toLowerCase().includes(kw) ||
      (g.meaning_vi ?? "").toLowerCase().includes(kw),
  );
});

watch(
  items,
  (list: GrammarSummary[]) => {
    if (!list.some((g) => g.id === selectedId.value))
      selectedId.value = list[0]?.id ?? null;
  },
  { immediate: true },
);

const { data: detail } = useQuery({
  queryKey: ["grammarDetail", selectedId],
  queryFn: () => getGrammarDetail(getDb(), selectedId.value as number),
  enabled: computed(() => selectedId.value != null),
});
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="mb-4 shrink-0">
      <h2 class="mb-3 text-2xl font-bold">Ngữ pháp</h2>
      <div class="flex flex-wrap items-center gap-3">
        <a-input
          v-model:value="query"
          allow-clear
          placeholder="Tìm mẫu ngữ pháp…"
          style="width: 260px"
        />
        <a-segmented v-model:value="level" :options="LEVELS" />
        <span class="text-sm text-muted">{{ items.length }} mẫu</span>
      </div>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-[320px_1fr] gap-4">
      <!-- Cột trái: danh sách mẫu ngữ pháp -->
      <ul class="n-card space-y-0.5 overflow-y-auto p-1.5">
        <li v-if="all && items.length === 0" class="p-6 text-center text-sm text-muted">
          Chưa có mẫu ngữ pháp {{ level
          }}{{ query.trim() ? " khớp từ khoá" : "" }}.
        </li>
        <li v-for="(g, i) in items" :key="g.id">
          <button
            type="button"
            :aria-current="selectedId === g.id"
            @click="selectedId = g.id"
            :class="[
              'flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors',
              selectedId === g.id ? 'bg-accent-soft' : 'hover:bg-accent-soft/60',
            ]"
          >
            <span class="w-5 shrink-0 text-xs text-muted">{{ i + 1 }}</span>
            <span class="min-w-0">
              <span class="jp block text-lg font-semibold">{{ g.title }}</span>
              <span
                v-if="g.meaning_vi"
                class="block truncate text-sm text-muted"
                >{{ g.meaning_vi }}</span
              >
            </span>
          </button>
        </li>
      </ul>

      <!-- Cột phải; key: đổi mẫu thì cuộn về đầu -->
      <div :key="selectedId ?? 0" class="n-card overflow-y-auto p-7 [scrollbar-gutter:stable]">
        <GrammarContent v-if="detail" :grammar="detail" />
        <p v-else class="text-muted">Chọn một mẫu ngữ pháp ở danh sách bên trái.</p>
      </div>
    </div>
  </div>
</template>
