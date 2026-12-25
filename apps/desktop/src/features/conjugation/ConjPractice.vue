<script setup lang="ts">
// Luyện chia thể: cho một từ cùng cấp + một thể, người học gõ dạng đã chia (kana, kanji hoặc romaji).
import { nextTick, ref, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { getDb } from "../../db/client";
import { listConjugatableWords } from "@nihongo/core/db/words.repo";
import type { ConjKind, ConjLevel } from "@nihongo/core/conjugation/conjugate";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import { useConjPractice } from "@nihongo/core/conjugation/useConjPractice";

const props = defineProps<{ kind: ConjKind; formIds: string[]; defaultLevel: ConjLevel; hideLevel?: boolean }>();

const LEVELS = ["N5", "N4", "N3"].map((v) => ({ value: v, label: `Từ ${v}` }));
const level = ref<ConjLevel>(props.defaultLevel);
watch(() => props.defaultLevel, (v) => (level.value = v));

const { data: words, isLoading } = useQuery({
  queryKey: ["conj-pool", level, () => props.kind],
  queryFn: () => listConjugatableWords(getDb(), level.value, props.kind),
});
const { q, answer, result, score, next, submit } = useConjPractice(words, () => props.kind, () => props.formIds);

const inputEl = ref<{ focus: () => void } | null>(null);
watch(q, () => nextTick(() => inputEl.value?.focus()), { immediate: true });
</script>

<template>
  <div class="rounded-xl border border-line p-4">
    <div class="mb-3 flex flex-wrap items-center gap-3">
      <h3 class="n-label">Luyện tập</h3>
      <a-select v-if="!hideLevel" v-model:value="level" :options="LEVELS" class="w-28" size="small" />
      <span class="ml-auto text-sm tabular-nums text-muted">
        Đúng {{ score.right }}/{{ score.total }}
      </span>
    </div>

    <p v-if="isLoading" class="text-muted">Đang tải…</p>
    <p v-else-if="!q" class="text-muted">Không có từ phù hợp ở cấp này.</p>
    <div v-else class="flex flex-col gap-3">
      <div>
        <div class="flex items-center gap-2">
          <span class="jp-write text-3xl">{{ q.base.w }}</span>
          <span v-if="q.base.w !== q.base.k" class="jp text-muted">{{ q.base.k }}</span>
          <SpeakButton :text="q.base.k" />
        </div>
        <p v-if="q.word.gloss" class="text-sm text-muted">{{ q.word.gloss }}</p>
        <p class="mt-2">
          Chia sang <span class="font-semibold text-accent">{{ q.form.name }}</span>
        </p>
      </div>

      <div class="flex gap-2">
        <a-input
          ref="inputEl"
          v-model:value="answer"
          :readonly="result !== null"
          placeholder="Gõ kana, kanji hoặc romaji (vd: kaite)…"
          aria-label="Câu trả lời"
          class="jp"
          @press-enter="submit"
        />
        <a-button v-if="result === null" type="primary" @click="submit">Kiểm tra</a-button>
        <a-button v-else type="primary" @click="next">Câu tiếp</a-button>
      </div>

      <div
        v-if="result !== null"
        :class="['flex items-center gap-2 rounded-lg px-3 py-2', result ? 'bg-accent-soft' : 'bg-danger/10']"
      >
        <span :class="result ? 'text-accent' : 'text-danger'">{{ result ? "✓ Đúng" : "✗ Chưa đúng" }}</span>
        <span class="jp text-lg">{{ q.form.w }}</span>
        <span v-if="q.form.w !== q.form.k" class="jp text-muted">{{ q.form.k }}</span>
        <SpeakButton :text="q.form.k" />
        <span class="ml-auto text-xs text-muted">Enter để sang câu tiếp</span>
      </div>
    </div>
  </div>
</template>
