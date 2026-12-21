<script setup lang="ts">
import { computed, ref } from "vue";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import {
  IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage,
  IonSearchbar, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonTitle, IonToolbar,
} from "@ionic/vue";
import { informationCircleOutline } from "ionicons/icons";
import { getDb } from "../db/client";
import { listBookmarkedWords, listWords, searchWords } from "@nihongo/core/db/words.repo";
import { WORD_TYPES, type WordType } from "@nihongo/core/shared/pos";

const FILTERS = [
  { value: "all", label: "Tất cả" },
  ...["N5", "N4", "N3", "N2", "N1"].map((v) => ({ value: v, label: v })),
  { value: "fav", label: "★" },
];

const query = ref("");
const filter = ref("all");
const wordType = ref<WordType>("all");
const q = computed(() => query.value.trim());

const { data: list, isError, isPlaceholderData } = useQuery({
  queryKey: ["word-list", q, filter, wordType],
  queryFn: async () => {
    const db = getDb();
    const t = wordType.value;
    if (filter.value === "fav") {
      const favs = await listBookmarkedWords(db, t);
      const kw = q.value.toLowerCase();
      return favs.filter((w) =>
        [w.headword, w.reading_kana, w.gloss ?? ""].some((s) => s.toLowerCase().includes(kw)),
      );
    }
    const level = filter.value === "all" ? undefined : filter.value;
    return q.value ? searchWords(db, q.value, level, t) : listWords(db, level, t);
  },
  placeholderData: keepPreviousData,
});
</script>

<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-title>Tra từ</ion-title>
        <ion-buttons slot="end">
          <ion-button router-link="/about" aria-label="Nguồn dữ liệu">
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
        <ion-segment v-model="filter">
          <ion-segment-button
            v-for="f in FILTERS"
            :key="f.value"
            :value="f.value"
            :aria-label="f.value === 'fav' ? 'Đã lưu' : f.label"
          >
            <ion-label>{{ f.label }}</ion-label>
          </ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list>
        <ion-item>
          <ion-select v-model="wordType" label="Loại từ" interface="action-sheet" cancel-text="Huỷ">
            <ion-select-option v-for="t in WORD_TYPES" :key="t.v" :value="t.v">{{ t.label }}</ion-select-option>
          </ion-select>
        </ion-item>
        <ion-item v-for="w in list" :key="w.id" :router-link="`/word/${w.id}`">
          <ion-label>
            <h2 class="jp" lang="ja">{{ w.headword }}</h2>
            <p class="jp" lang="ja">{{ w.reading_kana }}</p>
            <p>{{ w.gloss }}</p>
          </ion-label>
          <ion-badge v-if="w.jlpt_level" slot="end" color="light">{{ w.jlpt_level }}</ion-badge>
        </ion-item>
      </ion-list>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="list?.length === 0 && !isPlaceholderData" class="empty">
        {{ filter === "fav" && !q ? "Chưa có từ đã lưu." : "Không tìm thấy từ phù hợp." }}
      </p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
/* 7 nút vừa một hàng trên màn 375px */
ion-segment-button { min-width: 0; --padding-start: 4px; --padding-end: 4px; }
</style>
