<script setup lang="ts">
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { getActivity } from "@nihongo/core/db/progress.repo";
import { getDeckCounts, listDecks, listGrammarCards } from "@nihongo/core/db/srs.repo";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";
import { NEW_PER_DAY } from "../shared/constants";

const { data, isError, refetch } = useQuery({
  queryKey: ["srs-decks"],
  refetchOnWindowFocus: true, // số thẻ đến hạn đổi theo giờ, để app qua đêm vẫn đúng
  queryFn: async () => {
    const started = new Set((await listGrammarCards(getDb())).map((c) => c.deck_id));
    const groups = await Promise.all(
      ([["grammar", "Ngữ pháp"], ["vocab", "Từ vựng"], ["kanji", "Kanji"]] as const).map(async ([category, title]) => ({
        title,
        decks: await Promise.all(
          (await listDecks(getDb(), category))
            .filter((d) => category !== "grammar" || started.has(d.id)) // cấp chưa học mẫu nào thì chưa có gì để ôn
            .map(async (d) => ({ ...d, ...(await getDeckCounts(getDb(), d.id, NEW_PER_DAY)) })),
        ),
      })),
    );
    const due = groups.flatMap((g) => g.decks).reduce((n, d) => n + d.due, 0);
    return { groups, due, ...(await getActivity(getDb())) };
  },
});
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
      <section v-for="g in data?.groups" :key="g.title">
        <h2 class="h2">{{ g.title }}</h2>
        <p v-if="!g.decks.length" class="card none muted">Đọc xong một mẫu ngữ pháp, bấm “Đã học, đưa vào ôn” thì mẫu đó sẽ vào đây.</p>
        <div v-else class="card list">
          <div v-for="d in g.decks" :key="d.id" class="deck">
            <span class="text">
              <span class="name">{{ d.name }}</span>
              <span class="muted">Đến hạn {{ d.due }}<template v-if="d.category !== 'grammar'"> · Mới {{ d.newRemaining }}</template></span>
            </span>
            <RouterLink v-if="d.due + d.newRemaining" :to="`/review/session/${d.id}`" class="go" :aria-label="`Ôn ${d.name}`">Ôn</RouterLink>
            <span v-else class="muted">{{ d.level ? "Hôm nay xong" : "Chưa có thẻ" }}</span>
          </div>
        </div>
      </section>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.today { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: 16px; background: var(--acc-bg); color: var(--acc-fg); font-size: 14px; }
.see { margin-top: 6px; font-weight: 600; }
.none { margin: 0; padding: 14px 16px; font-size: 15px; }
.deck { display: flex; align-items: center; gap: 12px; min-height: 68px; padding: 10px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { font-size: 17px; font-weight: 600; }
.deck .muted { font-size: 14px; }
.go { display: grid; place-items: center; min-width: 64px; min-height: 44px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-weight: 600; }
</style>
