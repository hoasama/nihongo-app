<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  IonBackButton, IonBadge, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonTitle, IonToolbar,
} from "@ionic/vue";
import { star, starOutline } from "ionicons/icons";
import { useRoute } from "vue-router";
import { getDb } from "../db/client";
import { addBookmark, isBookmarked, removeBookmark } from "@nihongo/core/db/user.repo";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import FuriganaText from "../shared/FuriganaText.vue";
import SpeakButton from "../shared/SpeakButton.vue";
import { formatPos } from "@nihongo/core/shared/pos";

const route = useRoute();
const id = Number(route.params.id);
const saved = route.path.startsWith("/saved");
const qc = useQueryClient();

const { data: word, isError, isLoading } = useQuery({
  queryKey: ["word", id],
  queryFn: () => getWordDetail(getDb(), id),
});
const { data: marked } = useQuery({
  queryKey: ["bookmarked", id],
  queryFn: () => isBookmarked(getDb(), "word", id),
});
const { mutate: toggle, isPending, isError: saveFailed } = useMutation({
  mutationFn: () => (marked.value ? removeBookmark : addBookmark)(getDb(), "word", id),
  onSuccess: () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["bookmarked", id] }),
      qc.invalidateQueries({ queryKey: ["word-list"] }),
    ]),
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button :default-href="saved ? '/saved' : '/dictionary'" :text="saved ? 'Đã lưu' : 'Tra từ'" /></ion-buttons>
        <ion-title class="jp" lang="ja">{{ word?.headword }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            :disabled="marked === undefined || isPending"
            :aria-label="marked ? 'Bỏ lưu từ này' : 'Lưu từ này'"
            @click="toggle()"
          >
            <ion-icon slot="icon-only" :icon="marked ? star : starOutline" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <p v-if="saveFailed" role="alert">Chưa lưu được thay đổi. Hãy bấm lại ngôi sao.</p>
      <template v-if="word">
        <div class="row">
          <h1 class="jp headword" lang="ja">{{ word.headword }}</h1>
          <SpeakButton :text="word.reading_kana" />
        </div>
        <p class="jp reading" lang="ja">{{ word.reading_kana }}</p>
        <ion-badge v-if="word.jlpt_level" class="level">{{ word.jlpt_level }}</ion-badge>

        <ol class="card senses">
          <li v-for="(s, i) in word.senses" :key="i">
            <small v-if="formatPos(s.part_of_speech)">{{ formatPos(s.part_of_speech) }}</small>
            {{ s.gloss_vi || s.gloss_en }}
            <small v-if="s.gloss_vi && s.gloss_en">{{ s.gloss_en }}</small>
          </li>
        </ol>

        <template v-if="word.sentences.length">
          <h2>Câu ví dụ</h2>
          <div v-for="s in word.sentences" :key="s.id" class="card row sentence">
            <div>
              <p class="jp" lang="ja"><FuriganaText :text="s.furigana ?? s.jp_text" /></p>
              <small>{{ s.translation_en }}</small>
            </div>
            <SpeakButton :text="s.jp_text" />
          </div>
        </template>
      </template>
      <p v-else-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="!isLoading" class="empty">Không tìm thấy từ.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.row ion-button { min-width: 44px; min-height: 44px; }
.headword { font-size: 2.75rem; margin: 0; overflow-wrap: anywhere; }
.reading { font-size: 1.25rem; color: var(--ion-color-primary); margin: 4px 0 8px; }
.senses { padding: 16px 16px 4px 2.25rem; font-size: 1.125rem; }
.senses li { margin-bottom: 12px; }
small { display: block; color: var(--ion-color-medium); font-size: 0.875rem; }
h2 { font-size: 1.125rem; margin-top: 24px; }
.sentence { margin-bottom: 12px; padding: 8px 4px 12px 16px; }
.sentence p { font-size: 1.125rem; line-height: 2; margin: 0; }
</style>
