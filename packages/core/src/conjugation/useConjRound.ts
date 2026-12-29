import { computed, ref, watch, type Ref } from "vue";
import type { ConjugatableWord } from "../db/words.repo";
import type { ConjKind } from "./conjugate";
import { isCorrect, pickQuestion, practicePool, type Question } from "./practice";

const ROUND = 10;

/** Luyện chia thể theo lượt: tối đa 10 từ khác nhau, câu sai hỏi lại ở cuối lượt. Đổi vốn từ hoặc tập thể → lượt mới. */
export function useConjRound(words: Ref<ConjugatableWord[] | undefined>, kind: () => ConjKind, formIds: () => string[]) {
  const pool = computed(() => practicePool(words.value ?? [], kind()));
  const queue = ref<Question[]>([]);
  const index = ref(0);
  const size = ref(0); // số câu của lượt, không tính câu hỏi lại
  const right = ref(0); // đúng ngay lần đầu
  const answer = ref("");
  const result = ref<boolean | null>(null);
  const q = computed<Question | undefined>(() => queue.value[index.value]);
  const done = computed(() => size.value > 0 && !q.value);

  function start() {
    const list: Question[] = [];
    let rest = pool.value;
    while (list.length < ROUND) {
      const x = pickQuestion(rest, kind(), formIds());
      if (!x) break;
      list.push(x);
      rest = rest.filter((w) => w.id !== x.word.id);
    }
    queue.value = list;
    size.value = list.length;
    index.value = 0;
    right.value = 0;
    answer.value = "";
    result.value = null;
  }
  watch([pool, () => formIds().join()], start, { immediate: true });

  function submit() {
    if (!q.value) return;
    if (result.value !== null) { // bấm lần 2 = câu tiếp
      index.value += 1;
      answer.value = "";
      result.value = null;
      return;
    }
    if (!answer.value.trim()) return;
    result.value = isCorrect(answer.value, q.value.form);
    if (!result.value) queue.value.push(q.value);
    else if (index.value < size.value) right.value += 1;
  }
  return { q, queue, index, size, right, answer, result, done, start, submit };
}
