<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { listGrammar } from "@nihongo/core/db/grammar.repo";
import { getDb } from "../db/client";
import SearchBox from "../shared/SearchBox.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS } from "../shared/constants";

const query = ref("");
const level = ref("N5");
const { data: all, isError } = useQuery({
  queryKey: ["grammar-list", level],
  queryFn: () => listGrammar(getDb(), level.value),
});
const list = computed(() => {
  const kw = query.value.trim().normalize("NFC").toLowerCase();
  return all.value
    ?.map((g, i) => ({ ...g, lesson: i + 1 }))
    .filter((g) => [g.title, g.structure, g.meaning_vi].some((s) => s?.toLowerCase().includes(kw)));
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/learn" text="Học" /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <div class="head">
          <div class="head-row"><h1>Ngữ pháp</h1></div>
          <SearchBox v-model="query" label="Tìm mẫu ngữ pháp" placeholder="〜てください, xin hãy…" />
          <SegmentPicker v-model="level" class="levels" label="Cấp JLPT" :options="LEVELS" />
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div v-if="list?.length" class="card list">
        <RouterLink v-for="g in list" :key="g.id" :to="`/learn/grammar/${g.id}`" class="press item">
          <span class="no muted">{{ g.lesson }}</span>
          <span class="text">
            <span lang="ja" class="title">{{ g.title }}</span>
            <span class="clamp muted">{{ g.meaning_vi }}</span>
          </span>
        </RouterLink>
      </div>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="list?.length === 0" class="empty">Không có mẫu {{ level }} phù hợp.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.levels { margin: 12px 0 16px; }
.item { display: flex; gap: 12px; padding: 12px 16px; }
.no { flex: none; width: 26px; font-size: 14px; line-height: 27px; font-variant-numeric: tabular-nums; }
.text { min-width: 0; display: flex; flex-direction: column; }
.title { font-size: 18px; font-weight: 600; color: var(--accent); }
.clamp { font-size: 15px; }
</style>
