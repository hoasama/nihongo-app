<script setup lang="ts">
import { computed, ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { RouterLink, useRoute } from "vue-router";
import { writtenForms } from "@nihongo/core/conjugation/conjugate";
import { getWordKanji } from "@nihongo/core/db/kanji.repo";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import { primaryPos } from "@nihongo/core/shared/pos";
import { getDb } from "../db/client";
import BookmarkButton from "../shared/BookmarkButton.vue";
import DetailPage from "../shared/DetailPage.vue";
import ExampleCard from "../shared/ExampleCard.vue";
import Icon from "../shared/Icon.vue";
import SpeakButton from "../shared/SpeakButton.vue";
import { settings } from "../shared/settings";
import { useTab } from "../shared/useTab";

const SENSES = 2; // số nghĩa và câu ví dụ hiện sẵn
const SENTENCES = 1;
const id = Number(useRoute().params.id);
const { base } = useTab();
const allSenses = ref(false);
const allSentences = ref(false);

const { data: word, isError, isLoading } = useQuery({
  queryKey: ["word", id],
  queryFn: () => getWordDetail(getDb(), id),
});
const { data: kanji } = useQuery({ queryKey: ["word-kanji", id], queryFn: () => getWordKanji(getDb(), id) });

// Mặc định chỉ hiện nghĩa tiếng Việt (tiếng Anh kèm theo nếu bật trong Cài đặt); từ chưa có nghĩa Việt nào thì hiện tiếng Anh.
const senses = computed(() => {
  const all = word.value?.senses ?? [];
  if (allSenses.value) return all;
  const vi = all.filter((s) => s.gloss_vi);
  return (vi.length ? vi : all).slice(0, SENSES);
});
const moreSenses = computed(() => (word.value?.senses.length ?? 0) - senses.value.length);
const hasEn = computed(() => word.value?.senses.some((s) => s.gloss_vi && s.gloss_en));
const firstHanViet = (s: string | null) => s?.split(",")[0].toLocaleUpperCase("vi") ?? "";
const hanViet = computed(() => kanji.value?.map((k) => firstHanViet(k.han_viet)).filter(Boolean).join(" "));
const pos = computed(() => primaryPos(word.value?.senses[0]?.part_of_speech));
// Từ đang xem trong câu ví dụ, kể cả khi đã chia (食べる → 食べました).
const highlight = computed(() => (word.value ? writtenForms(word.value) : []));
</script>

<template>
  <DetailPage type="word" :id="id" :found="!!word" :loading="isLoading" :failed="isError">
    <template v-if="word">
      <div class="top" :class="{ below: word.headword.length > 1 }">
        <h1 lang="ja" :class="{ long: word.headword.length > 3 }">{{ word.headword }}</h1>
        <div class="info">
          <div v-if="word.reading_kana !== word.headword" lang="ja" class="reading">{{ word.reading_kana }}</div>
          <div class="tags">
            <span v-if="hanViet" class="hv">{{ hanViet }}</span>
            <span v-if="pos" class="tag pos">{{ pos }}</span>
            <span v-if="word.jlpt_level" class="tag level">{{ word.jlpt_level }}</span>
          </div>
        </div>
        <div class="actions">
          <SpeakButton :text="word.reading_kana" />
          <BookmarkButton type="word" :id="id" />
        </div>
      </div>

      <ol class="card senses">
        <li v-for="(s, i) in senses" :key="i">
          {{ s.gloss_vi || s.gloss_en }}
          <span v-if="(allSenses || settings.showEnglish) && s.gloss_vi && s.gloss_en" lang="en" class="en">{{ s.gloss_en }}</span>
        </li>
      </ol>
      <button v-if="allSenses || moreSenses || (hasEn && !settings.showEnglish)" type="button" class="more" :aria-expanded="allSenses" @click="allSenses = !allSenses">
        {{ allSenses ? "Thu gọn" : "Xem thêm" }}<span v-if="!allSenses" class="sr"> nghĩa</span>
      </button>

      <template v-if="word.sentences.length">
        <h2 class="h2">Câu ví dụ</h2>
        <div class="stack">
          <ExampleCard
            v-for="s in allSentences ? word.sentences : word.sentences.slice(0, SENTENCES)"
            :key="s.id"
            :jp="s.jp_text"
            :furigana="s.furigana"
            :translation="s.translation_vi ?? s.translation_en"
            :english="!s.translation_vi"
            :highlight="highlight"
          />
        </div>
        <button v-if="word.sentences.length > SENTENCES" type="button" class="more" :aria-expanded="allSentences" @click="allSentences = !allSentences">
          {{ allSentences ? "Thu gọn" : "Xem thêm" }}<span v-if="!allSentences" class="sr"> câu</span>
        </button>
      </template>

      <template v-if="kanji?.length">
        <h2 class="h2">Chữ Hán trong từ</h2>
        <div class="chips">
          <RouterLink v-for="k in kanji" :key="k.id" :to="`${base}/kanji/${k.id}`" class="press chip">
            <span lang="ja" class="literal">{{ k.literal }}</span>
            <span class="name">{{ firstHanViet(k.han_viet) }}</span>
            <Icon name="next" :size="16" class="muted" />
          </RouterLink>
        </div>
      </template>
    </template>
  </DetailPage>
</template>

<style scoped>
.top { display: flex; align-items: center; gap: 8px 16px; }
.top.below { display: grid; grid-template-columns: minmax(0, 1fr) auto; } /* từ 2 chữ trở lên: cách đọc xuống hàng dưới */
.below .info { grid-area: 2 / 1 / auto / span 2; }
.info { flex: 1; min-width: 0; }
.actions { display: flex; flex: none; margin-right: -16px; } /* mép icon thẳng với mép thẻ bên dưới */
h1 { margin: 0; font-size: 64px; line-height: 1; font-weight: 500; overflow-wrap: anywhere; }
h1.long { font-size: 40px; line-height: 1.2; }
.reading { font-size: 22px; line-height: 1.3; color: var(--accent); }
.tags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 2px; }
.hv { margin-right: 4px; font-size: 14px; font-weight: 600; letter-spacing: 0.04em; color: var(--muted); }
.senses { margin: 16px 0 0; padding: 16px 16px 16px 38px; display: flex; flex-direction: column; gap: 10px; }
.senses li { font-size: 17px; font-weight: 500; }
.en { font-size: 14px; font-weight: 400; color: var(--muted); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { display: inline-flex; align-items: center; gap: 10px; height: 48px; padding: 0 12px 0 14px; border-radius: 12px; }
.literal { font-size: 24px; }
.name { font-size: 15px; font-weight: 600; }
</style>
