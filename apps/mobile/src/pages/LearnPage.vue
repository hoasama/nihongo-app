<script setup lang="ts">
import { RouterLink } from "vue-router";
import { IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import Icon from "../shared/Icon.vue";
import { useNextGrammar } from "../shared/useNextGrammar";

const ITEMS = [
  { char: "文", title: "Ngữ pháp", desc: "Mẫu câu N5–N1 kèm ví dụ", to: "/learn/grammar" },
  { char: "活", title: "Chia thể", desc: "Luyện chia động từ, tính từ", to: "/learn/conjugation" },
  { char: "読", title: "Luyện đọc", desc: "Đoạn văn ngắn có furigana", to: "/learn/reading" },
];

const { data: next } = useNextGrammar();
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar><div class="head"><div class="head-row"><h1>Học</h1></div></div></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="stack">
        <RouterLink v-for="it in ITEMS" :key="it.title" :to="it.to" class="card press item">
          <span lang="ja" aria-hidden="true" class="char">{{ it.char }}</span>
          <span class="text">
            <span class="title">{{ it.title }}</span>
            <span class="desc muted">{{ it.desc }}</span>
          </span>
          <Icon name="next" :size="16" class="muted" />
        </RouterLink>
      </div>
      <template v-if="next">
        <h2 class="h2">Học tiếp</h2>
        <RouterLink :to="`/learn/grammar/${next.id}`" class="card press item">
          <span class="text">
            <span class="desc muted">Ngữ pháp {{ next.jlpt_level }} · Bài {{ next.lesson }}</span>
            <span lang="ja" class="title">{{ next.title }}</span>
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
