<script setup lang="ts">
import { computed, ref } from "vue";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage,
  IonSearchbar, IonSelect, IonSelectOption, IonTitle, IonToolbar,
} from "@ionic/vue";
import { informationCircleOutline } from "ionicons/icons";
import { useRoute } from "vue-router";
import { getDb } from "../db/client";
import { listBookmarkedWords, listWords, searchWords } from "@nihongo/core/db/words.repo";
import { WORD_TYPES, type WordType } from "@nihongo/core/shared/pos";

const LEVELS = ["N5", "N4", "N3", "N2", "N1"];

// Trang này dùng cho cả tab Tra từ và tab Đã lưu.
const saved = useRoute().path.startsWith("/saved");
const base = saved ? "/saved" : "/dictionary";

const query = ref("");
const level = ref("all");
const wordType = ref<WordType>("all");
const q = computed(() => query.value.trim());

const { data: list, isError, isPlaceholderData } = useQuery({
  queryKey: ["word-list", saved, q, level, wordType],
  queryFn: async () => {
    const db = getDb();
    const t = wordType.value;
    if (saved) return listBookmarkedWords(db, t, q.value);
    const lv = level.value === "all" ? undefined : level.value;
    return q.value ? searchWords(db, q.value, lv, t) : listWords(db, lv, t);
  },
  placeholderData: keepPreviousData,
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>{{ saved ? "Đã lưu" : "Tra từ" }}</ion-title>
        <ion-buttons v-if="!saved" slot="end">
          <ion-button router-link="/dictionary/about" aria-label="Nguồn dữ liệu">
            <ion-icon slot="icon-only" :icon="informationCircleOutline" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          v-model="query"
          :debounce="250"
          placeholder="食べる, たべる, taberu, ăn…"
          autocapitalize="off"
          :autocorrect="false"
        />
      </ion-toolbar>
      <ion-toolbar>
        <div class="filters">
          <ion-select
            v-if="!saved"
            v-model="level"
            aria-label="Cấp JLPT"
            interface="action-sheet"
            cancel-text="Huỷ"
            :class="{ on: level !== 'all' }"
          >
            <ion-select-option value="all">Mọi cấp</ion-select-option>
            <ion-select-option v-for="l in LEVELS" :key="l" :value="l">{{ l }}</ion-select-option>
          </ion-select>
          <ion-select
            v-model="wordType"
            aria-label="Loại từ"
            interface="action-sheet"
            cancel-text="Huỷ"
            :class="{ on: wordType !== 'all' }"
          >
            <ion-select-option v-for="t in WORD_TYPES" :key="t.v" :value="t.v">{{ t.label }}</ion-select-option>
          </ion-select>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list class="card words">
        <ion-item v-for="w in list" :key="w.id" :router-link="`${base}/word/${w.id}`">
          <ion-label>
            <h2 class="jp" lang="ja">{{ w.headword }}</h2>
            <p class="jp" lang="ja">{{ w.reading_kana }}</p>
            <p>{{ w.gloss }}</p>
          </ion-label>
          <ion-badge v-if="w.jlpt_level" slot="end" class="level">{{ w.jlpt_level }}</ion-badge>
        </ion-item>
      </ion-list>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="list?.length === 0 && !isPlaceholderData" class="empty">
        {{ saved && !q && wordType === "all" ? "Chưa có từ đã lưu." : "Không tìm thấy từ phù hợp." }}
      </p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
ion-searchbar { --background: var(--panel); }
.filters { display: flex; gap: 8px; padding: 0 12px 8px; } /* toolbar đã đệm sẵn 4px */
.filters ion-select {
  width: auto;
  min-height: 44px;
  --padding-start: 14px;
  --padding-end: 14px;
  border-radius: 22px;
  background: var(--panel);
}
.filters .on { background: var(--pastel); color: var(--pastel-text); }
.words { margin: 8px 16px 24px; padding: 0; overflow: hidden; }
.words p { color: var(--ion-color-medium); }
.words ion-item:last-child { --border-width: 0; --inner-border-width: 0; }
</style>
