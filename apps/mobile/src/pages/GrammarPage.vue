<script setup lang="ts">
import { computed } from "vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { useRoute } from "vue-router";
import { getGrammarDetail } from "@nihongo/core/db/grammar.repo";
import { setSetting } from "@nihongo/core/db/user.repo";
import { formsOf, highlightsOf, parseStructure, splitExplanation } from "@nihongo/core/grammar/pattern";
import { getDb } from "../db/client";
import DetailPage from "../shared/DetailPage.vue";
import ExampleCard from "../shared/ExampleCard.vue";

const id = Number(useRoute().params.id);
const qc = useQueryClient();
const { data: grammar, isError, isLoading } = useQuery({
  queryKey: ["grammar", id],
  queryFn: () => getGrammarDetail(getDb(), id),
});
// Cho mục "Học tiếp" ở tab Học
void setSetting(getDb(), "lastGrammarId", String(id)).then(() => qc.invalidateQueries({ queryKey: ["last-grammar"] }));

const points = computed(() => splitExplanation(grammar.value?.explanation_vi ?? ""));
const forms = computed(() => (grammar.value ? formsOf(grammar.value.title) : []));
const highlight = computed(() => (grammar.value ? highlightsOf(grammar.value.title) : []));
</script>

<template>
  <DetailPage type="grammar" :id="id" :found="!!grammar" :loading="isLoading" :failed="isError">
    <template v-if="grammar">
      <div class="title">
        <h1 lang="ja">{{ grammar.title }}</h1>
        <span class="tag level">{{ grammar.jlpt_level }}</span>
      </div>
      <div class="meaning">{{ grammar.meaning_vi }}</div>

      <h2 v-if="grammar.structure || points.length" class="h2">Cấu trúc</h2>
      <div v-if="grammar.structure" lang="ja" class="structure">
        <span v-for="(t, i) in parseStructure(grammar.structure)" :key="i" :class="t.kind">{{ t.text }}</span>
      </div>
      <ul v-if="points.length">
        <li v-for="p in points" :key="p">{{ p }}</li>
      </ul>

      <template v-if="forms.length">
        <h2 class="h2">Các thể</h2>
        <div class="card list">
          <div v-for="f in forms" :key="f.label" class="form">
            <div class="muted">{{ f.label }}</div>
            <div lang="ja" class="pair"><span class="hl">{{ f.form }}</span><span class="ex">{{ f.example }}</span></div>
          </div>
        </div>
      </template>

      <template v-if="grammar.examples.length">
        <h2 class="h2">Ví dụ</h2>
        <div class="stack">
          <ExampleCard v-for="(e, i) in grammar.examples" :key="i" :jp="e.jp" :furigana="e.furigana" :translation="e.vi" :highlight="highlight" />
        </div>
      </template>
    </template>
  </DetailPage>
</template>

<style scoped>
.title { display: flex; align-items: center; gap: 10px; }
h1 { margin: 0; font-size: 30px; line-height: 1.25; font-weight: 700; }
.meaning { font-size: 18px; color: var(--text2); }
.structure { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 22px; }
.slot { padding: 2px 12px; border: 1.5px dashed var(--slot); border-radius: 8px; font-size: 17px; }
.jp { color: var(--accent); font-weight: 700; }
.note { font-size: 15px; color: var(--muted); }
ul { margin: 12px 0 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; color: var(--text2); font-size: 15px; }
.form { padding: 10px 16px; }
.form .muted { font-size: 13px; }
.pair { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; font-size: 17px; }
.ex { font-size: 15px; color: var(--text2); }
</style>
