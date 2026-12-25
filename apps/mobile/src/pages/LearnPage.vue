<script setup lang="ts">
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { getGrammarDetail, listGrammar } from "@nihongo/core/db/grammar.repo";
import { getSetting } from "@nihongo/core/db/user.repo";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";

const ITEMS = [
  { char: "文", title: "Ngữ pháp", desc: "Mẫu câu N5–N1 kèm ví dụ", to: "/learn/grammar" },
  { char: "活", title: "Chia thể", desc: "Luyện chia động từ, tính từ", to: "/learn/conjugation" },
  { char: "読", title: "Luyện đọc", desc: "Đoạn văn ngắn có furigana" },
];

// Mẫu ngữ pháp mở gần nhất (GrammarPage ghi lại).
const { data: last } = useQuery({
  queryKey: ["last-grammar"],
  queryFn: async () => {
    const id = Number(await getSetting(getDb(), "lastGrammarId"));
    const g = id ? await getGrammarDetail(getDb(), id) : null;
    if (!g) return null;
    const lesson = (await listGrammar(getDb(), g.jlpt_level)).findIndex((x) => x.id === id) + 1;
    return { ...g, lesson };
  },
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar><div class="head"><div class="head-row"><h1>Học</h1></div></div></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="stack">
        <component :is="it.to ? RouterLink : 'div'" v-for="it in ITEMS" :key="it.title" :to="it.to" class="card item" :class="{ press: it.to }">
          <span lang="ja" aria-hidden="true" class="char">{{ it.char }}</span>
          <span class="text">
            <span class="title">{{ it.title }}</span>
            <span class="desc muted">{{ it.desc }}</span>
          </span>
          <Icon v-if="it.to" name="next" :size="16" class="muted" />
          <span v-else class="tag pos">Sắp có</span>
        </component>
      </div>
      <template v-if="last">
        <h2 class="h2">Học tiếp</h2>
        <RouterLink :to="`/learn/grammar/${last.id}`" class="card press item">
          <span class="text">
            <span class="desc muted">Ngữ pháp {{ last.jlpt_level }} · Bài {{ last.lesson }}</span>
            <span lang="ja" class="title">{{ last.title }}</span>
          </span>
          <Icon name="next" :size="16" class="muted" />
        </RouterLink>
      </template>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.item { display: flex; align-items: center; gap: 16px; padding: 16px; }
.char { flex: none; width: 52px; height: 52px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); display: grid; place-items: center; font-size: 26px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.title { font-size: 18px; font-weight: 600; }
.desc { font-size: 14px; }
</style>
