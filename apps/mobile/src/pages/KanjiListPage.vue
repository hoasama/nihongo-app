<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { listByLevel, searchKanji } from "@nihongo/core/db/kanji.repo";
import { getDb } from "../db/client";
import SearchBox from "../shared/SearchBox.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS } from "../shared/constants";

const query = ref("");
const level = ref("N5");
const q = computed(() => query.value.trim());
const { data: list, isError, isPlaceholderData } = useQuery({
  queryKey: ["kanji-list", q, level],
  queryFn: () => (q.value ? searchKanji(getDb(), q.value) : listByLevel(getDb(), level.value)),
  placeholderData: keepPreviousData,
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div class="head">
          <div class="head-row"><h1>Kanji</h1></div>
          <SearchBox v-model="query" label="Tìm kanji" placeholder="日, học, ngày…" />
          <SegmentPicker v-if="!q" v-model="level" class="levels" label="Cấp JLPT" :options="LEVELS" />
          <div v-else class="levels" />
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="grid">
        <RouterLink v-for="k in list" :key="k.id" :to="`/kanji/kanji/${k.id}`" class="card press cell">
          <span lang="ja" class="literal">{{ k.literal }}</span>
          <span class="name">{{ k.han_viet?.split(",")[0].toLocaleUpperCase("vi") }}</span>
          <span class="meaning muted">{{ k.meaning_vi || k.meaning_en }}</span>
        </RouterLink>
      </div>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="list?.length === 0 && !isPlaceholderData" class="empty">Không tìm thấy kanji phù hợp.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.levels { margin: 12px 0 16px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; }
/* N1 có hơn 1300 ô: chỉ vẽ ô đang thấy */
.cell { display: flex; flex-direction: column; align-items: center; padding: 10px 6px; min-width: 0; content-visibility: auto; contain-intrinsic-size: auto 104px; }
.literal { font-size: 32px; line-height: 1.25; font-weight: 500; color: var(--accent); }
.name { min-height: 20px; font-size: 13px; font-weight: 600; }
.meaning { max-width: 100%; min-height: 18px; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
