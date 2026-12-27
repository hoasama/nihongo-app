<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { getActivity } from "@nihongo/core/db/progress.repo";
import { getDeckCounts, listDecks } from "@nihongo/core/db/srs.repo";
import type { DeckCategory } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS, NEW_PER_DAY, NOUN } from "../shared/constants";

const level = ref("N5");
const { data, isError, refetch } = useQuery({
  queryKey: ["srs-decks"],
  refetchOnWindowFocus: true, // số thẻ đến hạn đổi theo giờ, để app qua đêm vẫn đúng
  queryFn: async () => {
    const all = (await Promise.all((["grammar", "vocab", "kanji"] as const).map((c) => listDecks(getDb(), c)))).flat();
    const decks = await Promise.all(all.map(async (d) => ({ ...d, ...(await getDeckCounts(getDb(), d.id, NEW_PER_DAY)) })));
    return { decks, due: decks.reduce((n, d) => n + d.due, 0), ...(await getActivity(getDb())) };
  },
});
const toReview = computed(() => data.value?.decks.filter((d) => d.due).sort((a, b) => b.due - a.due) ?? []);
// Mẫu ngữ pháp mới được thêm từ trang chi tiết, từ và kanji đã lưu học ở tab Đã lưu.
const toLearn = computed(() => data.value?.decks.filter((d) => d.level === level.value && d.category !== "grammar") ?? []);
const newNoun = (category: DeckCategory) => `${NOUN[category === "vocab" ? "word" : "kanji"]} mới`;
onIonViewWillEnter(() => void refetch());
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar><div class="head"><div class="head-row"><h1>Ôn tập</h1></div></div></ion-toolbar>
    </ion-header>
    <ion-content>
      <RouterLink v-if="data" to="/review/progress" class="today">
        <span class="text">
          <span class="name">{{ data.due ? `Hôm nay còn ${data.due} thẻ đến hạn` : "Không còn thẻ nào đến hạn" }}</span>
          <span>Đã ôn {{ data.reviewedToday }} thẻ · Học {{ data.streak }} ngày liên tiếp</span>
          <span class="see">Xem tiến độ</span>
        </span>
        <Icon name="next" :size="16" />
      </RouterLink>
      <template v-if="data">
        <h2 class="h2">Cần ôn hôm nay</h2>
        <div class="card list">
          <div v-for="d in toReview" :key="d.id" class="deck">
            <span class="text">
              <span class="name">{{ d.name }}</span>
              <span class="muted">{{ d.due }} thẻ đến hạn</span>
            </span>
            <RouterLink :to="`/review/session/${d.id}`" class="go due" :aria-label="`Ôn ${d.name}`">Ôn</RouterLink>
          </div>
          <div v-if="!toReview.length" class="deck">
            <Icon name="done" :size="24" class="ok" />
            <span class="name">Hôm nay đã ôn xong</span>
          </div>
        </div>

        <h2 class="h2">Học thẻ mới</h2>
        <SegmentPicker v-model="level" class="levels" label="Cấp JLPT" :options="LEVELS" />
        <div class="card list">
          <div v-for="d in toLearn" :key="d.id" class="deck">
            <span class="text">
              <span class="name">{{ d.name }}</span>
              <span class="muted">{{ d.newRemaining ? `${d.newRemaining} ${newNoun(d.category)} hôm nay` : `Hôm nay không còn ${newNoun(d.category)}` }}</span>
            </span>
            <RouterLink v-if="d.newRemaining" :to="`/review/session/${d.id}?new`" class="go" :aria-label="`Học ${d.name}`">Học</RouterLink>
            <Icon v-else name="done" :size="24" class="ok" />
          </div>
        </div>
      </template>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.today { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 16px; background: var(--acc-bg); color: var(--acc-fg); font-size: 14px; }
.see { margin-top: 6px; font-weight: 600; }
.levels { margin-bottom: 8px; }
.deck { display: flex; align-items: center; gap: 12px; min-height: 68px; padding: 10px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { font-size: 17px; font-weight: 600; }
.deck .muted { font-size: 14px; }
.go { display: grid; place-items: center; min-width: 64px; min-height: 44px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-weight: 600; }
.go.due { background: var(--btn); color: var(--on-btn); }
.ok { color: var(--lv-fg); }
</style>
