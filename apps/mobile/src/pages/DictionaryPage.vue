<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonSelect, IonSelectOption, IonToolbar } from "@ionic/vue";
import { chevronDown } from "ionicons/icons";
import { getDb } from "../db/client";
import { listWords, searchWords } from "@nihongo/core/db/words.repo";
import { WORD_TYPES, type WordType } from "@nihongo/core/shared/pos";
import Icon from "../shared/Icon.vue";
import SearchBox from "../shared/SearchBox.vue";
import WordRow from "../shared/WordRow.vue";
import { LEVELS } from "../shared/constants";

const query = ref("");
const level = ref("all");
const wordType = ref<WordType>("all");
// Một chữ cái Latin khớp phần đầu của cả chục nghìn từ, tìm mất hơn nửa giây: chờ gõ thêm.
const q = computed(() => query.value.trim().replace(/^[a-z]$/i, ""));

const { data: list, isError, isPlaceholderData } = useQuery({
  queryKey: ["word-list", q, level, wordType],
  queryFn: () => {
    const lv = level.value === "all" ? undefined : level.value;
    return q.value ? searchWords(getDb(), q.value, lv, wordType.value) : listWords(getDb(), lv, wordType.value);
  },
  placeholderData: keepPreviousData,
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div class="head">
          <div class="head-row">
            <h1>Tra từ</h1>
            <RouterLink to="/dictionary/about" class="ico" aria-label="Nguồn dữ liệu"><Icon name="info" :size="24" /></RouterLink>
          </div>
          <SearchBox v-model="query" label="Tìm từ" placeholder="食べる, たべる, taberu, ăn…" />
          <div class="filters">
            <ion-select
              v-model="level"
              aria-label="Cấp JLPT"
              interface="action-sheet"
              cancel-text="Huỷ"
              :toggle-icon="chevronDown"
              :class="{ on: level !== 'all' }"
            >
              <ion-select-option value="all">Mọi cấp</ion-select-option>
              <ion-select-option v-for="l in LEVELS" :key="l.value" :value="l.value">{{ l.label }}</ion-select-option>
            </ion-select>
            <ion-select
              v-model="wordType"
              aria-label="Loại từ"
              interface="action-sheet"
              cancel-text="Huỷ"
              :toggle-icon="chevronDown"
              :class="{ on: wordType !== 'all' }"
            >
              <ion-select-option v-for="t in WORD_TYPES" :key="t.v" :value="t.v">{{ t.label }}</ion-select-option>
            </ion-select>
          </div>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div v-if="list?.length" class="card list">
        <RouterLink v-for="w in list" :key="w.id" :to="`/dictionary/word/${w.id}`" class="press item">
          <WordRow :headword="w.headword" :reading="w.reading_kana" :meaning="w.gloss" :english="!!w.gloss_is_en" :level="w.jlpt_level" />
        </RouterLink>
      </div>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="list?.length === 0 && !isPlaceholderData" class="empty">Không tìm thấy từ phù hợp.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.item { display: block; }
.filters { display: flex; gap: 8px; margin: 12px 0 16px; }
.filters ion-select {
  width: auto;
  min-height: 36px;
  --padding-start: 14px;
  --padding-end: 12px;
  border-radius: 18px;
  background: var(--panel);
  font-size: 15px;
}
.filters ion-select::part(icon) { width: 14px; height: 14px; }
.filters .on { background: var(--acc-bg); color: var(--acc-fg); font-weight: 500; }
.filters .on::part(icon) { color: inherit; }
</style>
