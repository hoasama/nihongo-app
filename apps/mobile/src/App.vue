<script setup lang="ts">
import { ref } from "vue";
import { IonApp, IonButton, IonProgressBar, IonRouterOutlet } from "@ionic/vue";
import { ensurePresetDecks } from "@nihongo/core/db/srs.repo";
import { getDb, initDb, seedProgress } from "./db/client";
import { loadSettings } from "./shared/settings";

const ready = ref(false);
const error = ref("");
const reload = () => location.reload();

initDb().then(() => ensurePresetDecks(getDb())).then(loadSettings).then(
  () => {
    ready.value = true;
    // Xin trình duyệt đừng tự dọn dữ liệu học.
    void navigator.storage.persist?.();
  },
  (e: Error) => (error.value = e.message),
);
</script>

<template>
  <ion-app>
    <ion-router-outlet v-if="ready" />
    <main v-else class="boot">
      <template v-if="error">
        <p role="alert" class="error">{{ error }}</p>
        <ion-button @click="reload">Thử lại</ion-button>
      </template>
      <template v-else-if="seedProgress !== null">
        <p>Đang tải từ điển (chỉ lần đầu)… {{ Math.round(seedProgress * 100) }}%</p>
        <ion-progress-bar :value="seedProgress" aria-label="Tiến độ tải từ điển" />
      </template>
      <p v-else>Đang mở…</p>
    </main>
  </ion-app>
</template>

<style scoped>
.boot { margin: auto; width: min(80%, 320px); text-align: center; }
.error { white-space: pre-line; overflow-wrap: anywhere; user-select: text; }
</style>
