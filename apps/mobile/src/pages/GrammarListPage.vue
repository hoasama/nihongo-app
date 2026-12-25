<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { listGrammar } from "@nihongo/core/db/grammar.repo";
import { listGrammarCards } from "@nihongo/core/db/srs.repo";
import { searchGrammar } from "@nihongo/core/grammar/search";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";
import LevelBar from "../shared/LevelBar.vue";
import SearchBox from "../shared/SearchBox.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS } from "../shared/constants";

const query = ref("");
const level = ref("N5");
const { data: all, isError: listFailed } = useQuery({
  queryKey: ["grammar-list"],
  queryFn: () => Promise.all(LEVELS.map((l) => listGrammar(getDb(), l.value))),
});
const { data: cards, isError: cardsFailed } = useQuery({ queryKey: ["grammar-cards"], queryFn: () => listGrammarCards(getDb()) });
const every = computed(() => {
  if (!cards.value) return undefined; // chờ đủ hai phần, khỏi nháy từ "chưa học" sang "đã học"
  const learned = new Set(cards.value.map((c) => c.item_id));
  return all.value?.flatMap((list) => list.map((g, i) => ({ ...g, lesson: i + 1, learned: learned.has(g.id) })));
});
const lessons = computed(() => every.value?.filter((g) => g.jlpt_level === level.value));
const next = computed(() => lessons.value?.find((g) => !g.learned));
// Đang tìm thì tìm ở mọi cấp, mỗi kết quả có nhãn cấp.
const searching = computed(() => !!query.value.trim());
const list = computed(() => (searching.value ? every.value && searchGrammar(every.value, query.value) : lessons.value));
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
          <SearchBox v-model="query" label="Tìm mẫu ngữ pháp" placeholder="kudasai, てください, xin hãy…" />
          <SegmentPicker v-if="!searching" v-model="level" class="levels" label="Cấp JLPT" :options="LEVELS" />
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div v-if="lessons?.length && !searching" class="stack top">
        <LevelBar class="card summary" :label="level" :total="lessons.length" :started="lessons.filter((g) => g.learned).length" />
        <RouterLink v-if="next" :to="`/learn/grammar/${next.id}`" class="next">
          <span class="text">
            <span class="small">Bài tiếp theo</span>
            <span lang="ja" class="name">{{ next.lesson }}. {{ next.title }}</span>
          </span>
          <Icon name="next" :size="16" />
        </RouterLink>
      </div>
      <div v-if="list?.length" class="card list">
        <RouterLink v-for="g in list" :key="g.id" :to="`/learn/grammar/${g.id}`" class="press item">
          <span class="no muted">{{ g.lesson }}</span>
          <span class="text">
            <span lang="ja" class="title">{{ g.title }}</span>
            <span class="clamp muted">{{ g.meaning_vi }}</span>
          </span>
          <span v-if="searching" class="tag level">{{ g.jlpt_level }}</span>
          <span v-if="g.learned" class="tag learned">Đã học</span>
        </RouterLink>
      </div>
      <p v-if="listFailed || cardsFailed" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="list?.length === 0" class="empty">Không có mẫu ngữ pháp phù hợp.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.levels { margin-top: 12px; }
.head { padding-bottom: 16px; }
.item { display: flex; gap: 12px; padding: 12px 16px; }
.no { flex: none; width: 26px; font-size: 14px; line-height: 27px; font-variant-numeric: tabular-nums; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.title { font-size: 18px; font-weight: 600; color: var(--accent); }
.clamp { font-size: 15px; }
.top { margin-bottom: 16px; }
.summary { padding: 12px 16px; }
.next { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 16px; background: var(--acc-bg); color: var(--acc-fg); }
.small { font-size: 14px; }
.name { font-size: 18px; font-weight: 600; }
.tag { align-self: center; }
.learned { background: var(--lv-bg); color: var(--lv-fg); }
</style>
