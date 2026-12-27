<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { getActivity, getForecast } from "@nihongo/core/db/progress.repo";
import { getDeckCounts, listDecks } from "@nihongo/core/db/srs.repo";
import type { DeckCategory } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS, NEW_PER_DAY, NOUN } from "../shared/constants";
import { useNextGrammar } from "../shared/useNextGrammar";

const CARDS_PER_MINUTE = 5; // ước chừng để báo thời gian ôn
const level = ref("N5");
const { data, isError, refetch } = useQuery({
  queryKey: ["srs-decks"],
  refetchOnWindowFocus: true, // số thẻ đến hạn đổi theo giờ, để app qua đêm vẫn đúng
  queryFn: async () => {
    const all = (await Promise.all((["grammar", "vocab", "kanji"] as const).map((c) => listDecks(getDb(), c)))).flat();
    const decks = await Promise.all(all.map(async (d) => ({ ...d, ...(await getDeckCounts(getDb(), d.id, NEW_PER_DAY)) })));
    const [, tomorrow] = await getForecast(getDb());
    return { decks, due: decks.reduce((n, d) => n + d.due, 0), tomorrow, ...(await getActivity(getDb())) };
  },
});
const toReview = computed(() => data.value?.decks.filter((d) => d.due).sort((a, b) => b.due - a.due) ?? []);
// Mẫu ngữ pháp mới được thêm từ trang chi tiết, từ và kanji đã lưu học ở tab Đã lưu.
const toLearn = computed(() => data.value?.decks.filter((d) => d.level === level.value && d.category !== "grammar") ?? []);
const noun = (category: DeckCategory) => NOUN[category === "vocab" ? "word" : "kanji"];
const { data: nextGrammar, refetch: refetchGrammar } = useNextGrammar();
onIonViewWillEnter(() => {
  void refetch();
  void refetchGrammar();
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div class="head">
          <div class="head-row">
            <h1>Ôn tập</h1>
            <RouterLink to="/review/progress" class="progress">Tiến độ</RouterLink>
          </div>
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <template v-if="data">
        <section v-if="data.due" class="today">
          <p class="count"><b>{{ data.due }}</b> thẻ cần ôn hôm nay</p>
          <p class="sub">
            <template v-if="data.streak"><Icon name="flame" :size="16" />{{ data.streak }} ngày liên tiếp · </template>khoảng {{ Math.ceil(data.due / CARDS_PER_MINUTE) }} phút
          </p>
          <RouterLink to="/review/session/all" class="main-btn start">Ôn ngay</RouterLink>
        </section>
        <section v-else class="today finished">
          <p class="title"><Icon name="done" :size="24" />{{ data.reviewedToday ? "Hôm nay ôn xong rồi" : "Hôm nay không có thẻ cần ôn" }}</p>
          <p v-if="data.reviewedToday || data.streak" class="sub">
            <template v-if="data.reviewedToday">Đã học {{ data.reviewedToday }} thẻ · </template><Icon name="flame" :size="16" />{{ data.streak }} ngày liên tiếp
          </p>
          <p v-if="data.tomorrow" class="sub">Ngày mai có {{ data.tomorrow }} thẻ</p>
        </section>

        <template v-if="toReview.length">
          <h2 class="h2">Gồm có</h2>
          <div class="card list">
            <RouterLink v-for="d in toReview" :key="d.id" :to="`/review/session/${d.id}`" class="press row" :aria-label="`Ôn ${d.name}, ${d.due} thẻ`">
              <span class="name">{{ d.name }}</span>
              <span class="muted">{{ d.due }} thẻ</span>
              <Icon name="next" :size="16" class="muted" />
            </RouterLink>
          </div>
        </template>

        <h2 class="h2">Học mới</h2>
        <SegmentPicker v-model="level" class="levels" label="Cấp JLPT" :options="LEVELS" />
        <div class="card list">
          <div v-for="d in toLearn" :key="d.id" class="row">
            <span class="text">
              <span class="name">{{ d.category === "vocab" ? "Từ vựng" : "Kanji" }}</span>
              <span class="muted">{{ d.newRemaining ? `${d.newRemaining} ${noun(d.category)} mới hôm nay` : "Đã học đủ hôm nay" }}</span>
            </span>
            <RouterLink v-if="d.newRemaining" :to="`/review/session/${d.id}?new`" class="go" :class="{ main: !data.due }" :aria-label="`Học ${d.name}`">Học</RouterLink>
            <Icon v-else name="done" :size="24" class="ok" />
          </div>
        </div>

        <template v-if="!data.due">
          <h2 class="h2">Muốn học thêm?</h2>
          <div class="card list">
            <RouterLink :to="nextGrammar ? `/review/grammar/${nextGrammar.id}` : '/learn/grammar'" class="press row">
              <span class="text">
                <span class="name">Ngữ pháp{{ nextGrammar ? ` ${nextGrammar.jlpt_level} · Bài ${nextGrammar.lesson}` : "" }}</span>
                <span v-if="nextGrammar" lang="ja" class="muted">{{ nextGrammar.title }}</span>
              </span>
              <Icon name="next" :size="16" class="muted" />
            </RouterLink>
            <RouterLink to="/learn/reading" class="press row">
              <span class="name">Luyện đọc</span>
              <Icon name="next" :size="16" class="muted" />
            </RouterLink>
          </div>
        </template>
      </template>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.progress { display: grid; place-items: center; min-height: 44px; padding: 0 4px; color: var(--accent); font-weight: 500; }
.today { padding: 16px; border-radius: 16px; background: var(--acc-bg); color: var(--acc-fg); }
.today p { margin: 0; }
.count { font-size: 17px; }
.count b { margin-right: 4px; font-size: 42px; line-height: 1.1; }
.title { display: flex; align-items: center; gap: 8px; font-size: 20px; font-weight: 600; }
.sub { margin-top: 4px; font-size: 14px; }
.sub svg { margin-right: 4px; vertical-align: -2px; }
.start { margin-top: 14px; }
.today.finished { background: var(--lv-bg); color: var(--lv-fg); }
.today .sub { margin-top: 4px; }
.levels { margin-bottom: 8px; }
.row { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { flex: 1; font-size: 17px; font-weight: 600; }
.row .muted { font-size: 14px; }
.go { display: grid; place-items: center; min-width: 64px; min-height: 44px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-weight: 600; }
.go.main { background: var(--btn); color: var(--on-btn); }
.ok { color: var(--lv-fg); }
</style>
