<script setup lang="ts">
// Một thể: cách chia, ví dụ, luyện tập. Thể "mix" là luyện tổng hợp mọi thể đến cấp đã chọn.
import { computed, ref } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { ADJ_FORMS, VERB_FORMS, type ConjKind, type ConjLevel } from "@nihongo/core/conjugation/conjugate";
import { RULE_LABEL, examplesOf, infoOf } from "@nihongo/core/conjugation/formInfo";
import { listGrammarByTitles } from "@nihongo/core/db/grammar.repo";
import { getDb } from "../db/client";
import ConjPractice from "../shared/ConjPractice.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import SpeakButton from "../shared/SpeakButton.vue";

const { params } = useRoute();
const kind: ConjKind = params.kind === "adj" ? "adj" : "verb";
const forms = (kind === "verb" ? VERB_FORMS : ADJ_FORMS).map(([id, name, level]) => ({ id, name, level }));
const form = forms.find((f) => f.id === params.form);
const info = form && infoOf(kind, form.id);
const examples = form ? examplesOf(kind, form.id) : {};

const { data: grammar } = useQuery({
  queryKey: ["conj-grammar", kind, params.form],
  queryFn: () => listGrammarByTitles(getDb(), info?.grammar ?? []),
});

const MIX_LEVELS: { value: ConjLevel; label: string }[] = [
  { value: "N5", label: "Thể N5" },
  { value: "N4", label: "Đến N4" },
  { value: "N3", label: "Đến N3" },
];
// Tính từ không có thể N3
const mixLevels = MIX_LEVELS.filter((l) => forms.some((f) => f.level === l.value));
const mixLevel = ref<ConjLevel>("N5");
const mixIds = computed(() => forms.filter((f) => f.level >= mixLevel.value).map((f) => f.id)); // "N5" > "N4" > "N3"
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/learn/conjugation" text="Chia thể" /></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <template v-if="form && info">
        <div class="title">
          <h1>{{ form.name }}</h1>
          <span class="tag level">{{ form.level }}</span>
        </div>
        <p class="use">{{ info.use }}</p>

        <h2 class="h2">Cách chia</h2>
        <div class="card list">
          <div v-for="(rule, group) in info.rules" :key="group" class="rule">
            <div class="group">{{ RULE_LABEL[group] }}</div>
            <div>{{ rule }}</div>
            <div v-for="ex in examples[group]" :key="ex.base" class="ex">
              <span lang="ja"><span class="muted">{{ ex.base }} →</span> <span class="hl">{{ ex.w }}</span></span>
              <SpeakButton class="muted" :text="ex.k" />
            </div>
          </div>
        </div>
        <p v-if="info.note" class="note">{{ info.note }}</p>

        <!-- Thể từ điển / thể thường chính là đề bài nên không có bài luyện riêng -->
        <ConjPractice v-if="form.id !== 'dict' && form.id !== 'plain'" :kind="kind" :form-ids="[form.id]" :default-level="form.level" />

        <template v-if="grammar?.length">
          <h2 class="h2">Mẫu ngữ pháp dùng thể này</h2>
          <div class="card list">
            <RouterLink v-for="g in grammar" :key="g.id" :to="`/learn/grammar/${g.id}`" class="press link">
              <span lang="ja">{{ g.title }}</span>
              <span class="tag level">{{ g.jlpt_level }}</span>
            </RouterLink>
          </div>
        </template>
      </template>

      <template v-else-if="params.form === 'mix'">
        <h1>Luyện tổng hợp</h1>
        <p class="use">Ngẫu nhiên một {{ kind === "verb" ? "động từ" : "tính từ" }} và một thể trong phạm vi:</p>
        <SegmentPicker v-model="mixLevel" label="Phạm vi thể" :options="mixLevels" />
        <!-- key: đổi phạm vi thì cấp của từ đổi theo -->
        <ConjPractice :key="mixLevel" :kind="kind" :form-ids="mixIds" :default-level="mixLevel" hide-level />
      </template>
      <p v-else class="empty">Không tìm thấy thể này.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
ion-content { --padding-top: 8px; }
.title { display: flex; align-items: center; gap: 10px; }
h1 { margin: 0; font-size: 28px; line-height: 1.25; font-weight: 700; }
.use { margin: 8px 0 16px; font-size: 17px; color: var(--text2); }
.rule { padding: 12px 4px 12px 16px; font-size: 16px; }
.group { font-size: 14px; font-weight: 600; color: var(--muted); }
.ex { display: flex; align-items: center; justify-content: space-between; font-size: 18px; }
.note { margin: 12px 0 0; padding: 12px 16px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-size: 15px; }
.link { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; padding: 8px 16px; font-size: 17px; }
</style>
