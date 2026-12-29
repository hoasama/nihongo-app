<script setup lang="ts">
// Luyện chia thể: cho một từ + một thể, người học gõ dạng đã chia (kana, kanji hoặc romaji).
import { nextTick, ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import type { ConjKind, ConjLevel } from "@nihongo/core/conjugation/conjugate";
import { useConjRound } from "@nihongo/core/conjugation/useConjRound";
import { listConjugatableWords } from "@nihongo/core/db/words.repo";
import { toFurigana } from "@nihongo/core/shared/furigana";
import { getDb } from "../db/client";
import FuriganaText from "./FuriganaText.vue";
import Icon from "./Icon.vue";
import SegmentPicker from "./SegmentPicker.vue";
import SpeakButton from "./SpeakButton.vue";

const props = defineProps<{ kind: ConjKind; formIds: string[]; defaultLevel: ConjLevel; hideLevel?: boolean }>();

const LEVELS = (["N5", "N4", "N3"] as const).map((v) => ({ value: v, label: `Từ ${v}` }));
const level = ref<ConjLevel>(props.defaultLevel);
const { data: words, isLoading, isError } = useQuery({
  queryKey: ["conj-pool", level, props.kind],
  queryFn: () => listConjugatableWords(getDb(), level.value, props.kind),
});
const { q, queue, index, size, right, answer, result, done, start, submit } = useConjRound(words, () => props.kind, () => props.formIds);

// Chỉ focus khi người học đã bắt đầu làm: mở trang mà focus luôn thì bàn phím bật lên che mất cách chia.
const input = ref<HTMLInputElement>();
async function run(action: () => void) {
  action();
  await nextTick();
  input.value?.focus();
}
</script>

<template>
  <h2 class="h2">Luyện tập</h2>
  <SegmentPicker v-if="!hideLevel" v-model="level" class="levels" label="Cấp của từ" :options="LEVELS" />

  <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
  <p v-else-if="isLoading" class="empty">Đang tải…</p>
  <div v-else-if="done" class="card finish">
    <Icon name="done" :size="48" class="tick" />
    <p class="score" role="status">Đúng {{ right }}/{{ size }}</p>
    <p v-if="right < size" class="muted">Các câu sai đã được hỏi lại tới khi đúng.</p>
    <button type="button" class="main-btn" @click="run(start)">Làm lượt nữa</button>
  </div>
  <p v-else-if="!q" class="empty">Không có từ phù hợp ở cấp này.</p>
  <form v-else class="card quiz" @submit.prevent="run(submit)">
    <div class="top">
      <progress :value="index + 1" :max="queue.length" aria-label="Tiến độ lượt luyện" />
      <span class="muted">{{ index + 1 }}/{{ queue.length }}</span>
    </div>
    <div class="word">
      <span lang="ja"><span class="base">{{ q.base.w }}</span> <span v-if="q.base.w !== q.base.k" class="muted">{{ q.base.k }}</span></span>
      <SpeakButton class="muted" :text="q.base.k" />
    </div>
    <div v-if="q.word.gloss" class="muted">{{ q.word.gloss }}</div>
    <div class="ask">Chia sang <span class="hl">{{ q.form.name }}</span></div>
    <!-- Không dùng v-model: nó bỏ qua chữ đang gõ dở bằng bàn phím Nhật, nút Kiểm tra sẽ bị khoá -->
    <input
      ref="input"
      :value="answer"
      lang="ja"
      :readonly="result !== null"
      aria-label="Câu trả lời"
      placeholder="Gõ kana, kanji hoặc romaji"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="go"
      @input="answer = ($event.target as HTMLInputElement).value"
    />
    <div role="status">
      <div v-if="result !== null" class="result" :class="{ right: result }">
        <span class="verdict">{{ result ? "Đúng" : "Chưa đúng" }}</span>
        <FuriganaText class="form" :text="toFurigana(q.form.w, q.form.k)" />
        <SpeakButton :text="q.form.k" />
      </div>
      <p v-if="result === false" class="muted again">Câu này sẽ hỏi lại ở cuối lượt.</p>
    </div>
    <!-- mousedown.prevent: chạm nút không làm ô nhập mất focus, bàn phím khỏi đóng rồi mở lại -->
    <button type="submit" class="main-btn" :disabled="result === null && !answer.trim()" @mousedown.prevent>
      {{ result === null ? "Kiểm tra" : index + 1 < queue.length ? "Câu tiếp" : "Xem kết quả" }}
    </button>
  </form>
</template>

<style scoped>
.levels { margin-bottom: 10px; }
.quiz { padding: 12px 16px 16px; }
.top { display: flex; align-items: center; gap: 12px; font-size: 14px; }
.word { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-right: -12px; }
.base { font-size: 32px; line-height: 1.3; font-weight: 500; overflow-wrap: anywhere; }
.ask { margin: 8px 0 12px; font-size: 17px; }
/* 16px trở lên thì iPhone không tự phóng to trang khi gõ */
input { display: block; width: 100%; height: 48px; padding: 0 14px; border: 1px solid var(--line2); border-radius: 12px; background: var(--well); color: var(--text); font: inherit; font-size: 18px; }
input::placeholder { font-size: 16px; color: var(--muted); opacity: 1; }
.result { display: flex; align-items: center; gap: 10px; margin-top: 12px; padding: 4px 4px 4px 14px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); }
.result.right { background: var(--lv-bg); color: var(--lv-fg); }
.result .ico { color: inherit; }
.verdict { flex: none; font-weight: 600; }
.form { flex: 1; min-width: 0; font-size: 18px; overflow-wrap: anywhere; }
.again { margin: 8px 0 0; font-size: 14px; }
.main-btn { margin-top: 12px; }
.finish { padding: 24px 16px 16px; text-align: center; }
.finish p { margin: 0; }
.tick { color: var(--accent); }
.score { font-size: 24px; font-weight: 700; }
</style>
