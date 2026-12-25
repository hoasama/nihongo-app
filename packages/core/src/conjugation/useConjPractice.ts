import { computed, ref, watch, type Ref } from "vue";
import type { ConjugatableWord } from "../db/words.repo";
import type { ConjKind } from "./conjugate";
import { isCorrect, pickQuestion, practicePool, type Question } from "./practice";

/** Phiên luyện chia thể: câu hỏi hiện tại, câu trả lời, điểm. Đổi vốn từ hoặc tập thể → câu mới, điểm về 0. */
export function useConjPractice(words: Ref<ConjugatableWord[] | undefined>, kind: () => ConjKind, formIds: () => string[]) {
  const pool = computed(() => practicePool(words.value ?? [], kind()));
  const q = ref<Question | null>(null);
  const answer = ref("");
  const result = ref<boolean | null>(null);
  const score = ref({ right: 0, total: 0 });

  function next() {
    q.value = pickQuestion(pool.value, kind(), formIds());
    answer.value = "";
    result.value = null;
  }
  watch(
    [pool, () => formIds().join()],
    () => {
      score.value = { right: 0, total: 0 };
      next();
    },
    { immediate: true },
  );

  function submit() {
    if (!q.value) return;
    if (result.value !== null) return next(); // Enter lần 2 = câu tiếp
    if (!answer.value.trim()) return;
    result.value = isCorrect(answer.value, q.value.form);
    score.value = { right: score.value.right + (result.value ? 1 : 0), total: score.value.total + 1 };
  }
  return { q, answer, result, score, next, submit };
}
