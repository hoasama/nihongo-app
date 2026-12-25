<script setup lang="ts">
import { RouterLink } from "vue-router";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { READINGS } from "@nihongo/core/reading/readings";
import { furiganaToPlain } from "@nihongo/core/shared/furigana";
import { genError, generated, genLoading } from "../shared/generated";
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/learn" text="Học" /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <div class="head"><div class="head-row"><h1>Luyện đọc</h1><RouterLink to="/learn/reading/new" class="new">Tạo bài</RouterLink></div></div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <!-- Rời trang tạo bài giữa chừng vẫn biết kết quả -->
      <RouterLink v-if="genLoading || genError" to="/learn/reading/new" class="card press status" role="status">
        {{ genLoading ? "Đang tạo bài…" : "Chưa tạo được bài. Chạm để xem lỗi." }}
      </RouterLink>
      <div class="card list">
        <RouterLink v-for="r in [...generated, ...READINGS]" :key="r.id" :to="`/learn/reading/${r.id}`" class="press item">
          <span class="text">
            <span lang="ja" class="title clamp">{{ furiganaToPlain(r.titleJp) }}</span>
            <span class="clamp muted">{{ r.titleVi }}</span>
          </span>
          <span class="tags">
            <span v-if="r.id.startsWith('gen-')" class="tag pos">AI</span>
            <span class="tag level">{{ r.level }}</span>
          </span>
        </RouterLink>
      </div>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.new { padding: 9px 16px; border-radius: 12px; background: var(--btn); color: var(--on-btn); font-size: 16px; font-weight: 600; }
.status { display: block; margin-bottom: 12px; padding: 12px 16px; }
.item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 15px; }
.title { font-size: 18px; font-weight: 600; }
.tags { flex: none; display: flex; flex-direction: column; gap: 4px; text-align: center; }
</style>
