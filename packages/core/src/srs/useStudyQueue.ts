import { computed, ref } from "vue";
import type { Queryable } from "../db/queryable";
import {
  getDueCards,
  getCardContent,
  getNewCards,
  getDeckCounts,
  recordReview,
  type ReviewScope,
} from "../db/srs.repo";
import type { Card, CardContent, Rating } from "../shared/types";

export interface QueueItem {
  card: Card;
  content: CardContent;
}

/** Trộn ngẫu nhiên tại chỗ (Fisher–Yates). */
function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Trộn thẻ; hai chiều của cùng một mục không đứng liền nhau (trừ khi chỉ có đúng mục đó).
 * shortcut: một từ nằm ở hai bộ (cấp và đã lưu) tính là hai mục, có thể đứng gần nhau khi ôn gộp; cần tách thì gộp nhóm theo item_id.
 */
export function mixCards<T extends Pick<Card, "deck_id" | "item_type" | "item_id">>(cards: T[]): T[] {
  const first = new Map<string, T>();
  const second = new Map<string, T>();
  for (const c of shuffle([...cards])) {
    const key = `${c.deck_id}:${c.item_type}:${c.item_id}`;
    (first.has(key) ? second : first).set(key, c);
  }
  // Lượt đầu hỏi mỗi mục một chiều bất kỳ, lượt sau hỏi chiều còn lại.
  const pairs = [...first.keys()].filter((k) => second.has(k));
  const half = Math.ceil(pairs.length / 2);
  const again = [...shuffle(pairs.slice(0, half)), ...shuffle(pairs.slice(half))];
  const out = [...pairs.map((k) => first.get(k)!), ...again.map((k) => second.get(k)!)];
  // Thẻ lẻ chen vào chỗ bất kỳ; thẻ lẻ đầu tiên đứng giữa hai lượt để tách cặp duy nhất.
  const singles = [...first].filter(([k]) => !second.has(k)).map(([, c]) => c);
  singles.forEach((c, i) => out.splice(i ? Math.floor(Math.random() * (out.length + 1)) : pairs.length, 0, c));
  return out;
}

/** deckId là loại hoặc null: ôn gộp nhiều bộ, không có thẻ mới. newPerDay = 0: chỉ ôn thẻ đến hạn. newOnly: chỉ học thẻ mới. */
export function useStudyQueue(db: Queryable, deckId: ReviewScope, newPerDay: number, newOnly = false) {
  const queue = ref<QueueItem[]>([]);
  const index = ref(0);
  const revealed = ref(false);
  const loading = ref(true);
  const failed = ref(false); // không đọc được bộ thẻ
  const left = ref(0); // hết lượt mà vẫn còn từng này thẻ đến hạn

  const current = computed<QueueItem | undefined>(() => queue.value[index.value]);
  const done = computed(() => !loading.value && !failed.value && index.value >= queue.value.length);
  const remaining = computed(() => Math.max(0, queue.value.length - index.value));

  async function build() {
    const counts = await getDeckCounts(db, deckId, newPerDay);
    const due = newOnly ? [] : await getDueCards(db, deckId, 200);
    const fresh = typeof deckId === "number" ? await getNewCards(db, deckId, counts.newRemaining) : [];
    // Trộn cả thẻ ôn lẫn thẻ mới, cả hai chiều Nhật → Việt và Việt → Nhật.
    const cards = mixCards([...due, ...fresh]);
    queue.value = await Promise.all(
      cards.map(async (card) => ({ card, content: await getCardContent(db, card) })),
    );
    index.value = 0;
    left.value = 0;
    revealed.value = false;
    loading.value = false;
  }

  function reveal() {
    revealed.value = true;
  }

  let grading = false; // bấm phím liên tiếp khi chưa ghi xong thì chỉ tính một lần
  async function grade(rating: Rating) {
    const item = current.value;
    if (!item || grading) return;
    grading = true;
    try {
      const card = await recordReview(db, item.card, rating);
      if (rating === "again") queue.value.push({ ...item, card }); // xem lại cuối phiên, theo lịch mới
      // Đếm lại lúc hết lượt: mỗi lượt có giới hạn số thẻ, và có thẻ vừa đến hạn trong lúc ôn.
      if (!newOnly && index.value + 1 >= queue.value.length) {
        await getDeckCounts(db, deckId, newPerDay).then((n) => (left.value = n.due), fail);
      }
      index.value += 1;
      revealed.value = false;
    } finally {
      grading = false;
    }
  }

  function fail(e: unknown) {
    console.error(e);
    failed.value = true;
    loading.value = false;
  }

  /** Lấy một lượt thẻ mới. */
  function start() {
    loading.value = true;
    build().catch(fail);
  }
  start();

  return { queue, current, done, loading, failed, remaining, left, revealed, reveal, grade, start };
}
