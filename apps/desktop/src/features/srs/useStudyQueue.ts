import { computed, ref } from "vue";
import { getDb } from "../../db/client";
import { useSettings } from "../../shared/settingsStore";
import {
  getDueCards,
  getCardContent,
  introduceNewCards,
  getDeckCounts,
  recordReview,
} from "@nihongo/core/db/srs.repo";
import type { Card, CardContent, Rating } from "@nihongo/core/shared/types";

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

export function useStudyQueue(deckId: number) {
  const queue = ref<QueueItem[]>([]);
  const index = ref(0);
  const revealed = ref(false);
  const loading = ref(true);
  const settings = useSettings();

  const current = computed<QueueItem | undefined>(() => queue.value[index.value]);
  const done = computed(() => !loading.value && index.value >= queue.value.length);
  const remaining = computed(() => Math.max(0, queue.value.length - index.value));

  async function build() {
    const db = getDb();
    const counts = await getDeckCounts(db, deckId, settings.srsNewPerDay);
    const due = await getDueCards(db, deckId, 200);
    const fresh = await introduceNewCards(db, deckId, counts.newRemaining);
    // Trộn cả thẻ ôn lẫn thẻ mới, cả hai chiều Nhật → Việt và Việt → Nhật.
    const cards = shuffle([...due, ...fresh]);
    queue.value = await Promise.all(
      cards.map(async (card) => ({ card, content: await getCardContent(db, card) })),
    );
    index.value = 0;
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
      const card = await recordReview(getDb(), item.card, rating);
      if (rating === "again") queue.value.push({ ...item, card }); // xem lại cuối phiên, theo lịch mới
      index.value += 1;
      revealed.value = false;
    } finally {
      grading = false;
    }
  }

  void build();

  return { current, done, loading, remaining, revealed, reveal, grade };
}
