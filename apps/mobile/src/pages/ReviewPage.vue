<script setup lang="ts">
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { getDeckCounts, listDecks } from "@nihongo/core/db/srs.repo";
import { getDb } from "../db/client";
import { NEW_PER_DAY } from "../shared/constants";

const { data: groups, isError, refetch } = useQuery({
  queryKey: ["srs-decks"],
  refetchOnWindowFocus: true, // số thẻ đến hạn đổi theo giờ, để app qua đêm vẫn đúng
  queryFn: () =>
    Promise.all(
      ([["vocab", "Từ vựng"], ["kanji", "Kanji"]] as const).map(async ([category, title]) => ({
        title,
        decks: await Promise.all(
          (await listDecks(getDb(), category)).map(async (d) => ({ ...d, ...(await getDeckCounts(getDb(), d.id, NEW_PER_DAY)) })),
        ),
      })),
    ),
});
onIonViewWillEnter(() => void refetch());
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar><div class="head"><div class="head-row"><h1>Ôn tập</h1></div></div></ion-toolbar>
    </ion-header>
    <ion-content>
      <section v-for="g in groups" :key="g.title">
        <h2 class="h2">{{ g.title }}</h2>
        <div class="card list">
          <div v-for="d in g.decks" :key="d.id" class="deck">
            <span class="text">
              <span class="name">{{ d.name }}</span>
              <span class="muted">Đến hạn {{ d.due }} · Mới {{ d.newRemaining }}</span>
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
section:first-child .h2 { margin-top: 0; }
.deck { display: flex; align-items: center; gap: 12px; min-height: 68px; padding: 10px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { font-size: 17px; font-weight: 600; }
.deck .muted { font-size: 14px; }
.go { display: grid; place-items: center; min-width: 64px; min-height: 44px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-weight: 600; }
</style>
