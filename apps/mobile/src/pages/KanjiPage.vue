<script setup lang="ts">
import { computed, ref } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { RouterLink, useRoute } from "vue-router";
import { getKanjiDetail, searchKanji } from "@nihongo/core/db/kanji.repo";
import { parseReadings } from "@nihongo/core/shared/readings";
import { useSpeak } from "../shared/useSpeak";
import { getDb } from "../db/client";
import DetailPage from "../shared/DetailPage.vue";
import Icon from "../shared/Icon.vue";
import SpeakButton from "../shared/SpeakButton.vue";
import StrokeOrder from "../shared/StrokeOrder.vue";
import WordRow from "../shared/WordRow.vue";
import { settings } from "../shared/settings";
import { useTab } from "../shared/useTab";

// NFKC đổi 4 bộ này ra chữ cũ, không có trong từ điển.
const JP_FORM: Record<string, string> = { 戶: "戸", 靑: "青", 黃: "黄", 黑: "黒" };
const WORDS = 4; // số từ hiện sẵn
const id = Number(useRoute().params.id);
const { base } = useTab();
const { speak } = useSpeak();
const allWords = ref(false);

const { data: kanji, isError, isLoading } = useQuery({
  queryKey: ["kanji", id],
  queryFn: async () => {
    const k = await getKanjiDetail(getDb(), id);
    if (!k) return null;
    // Dữ liệu chỉ có số bộ thủ; Unicode xếp 214 bộ liền nhau từ U+2F00, NFKC đổi về chữ thường dùng.
    const char = k.radical && String.fromCodePoint(0x2eff + Number(k.radical)).normalize("NFKC");
    const radical = char && (JP_FORM[char] ?? char);
    const name = radical && (await searchKanji(getDb(), radical)).find((r) => r.literal === radical)?.han_viet;
    return { ...k, radicalChar: radical, radicalName: name && name.split(",")[0] };
  },
});
const readings = computed(() =>
  [
    { label: "Âm On", list: parseReadings(kanji.value?.on_readings ?? null) },
    { label: "Âm Kun", list: parseReadings(kanji.value?.kun_readings ?? null) },
  ].filter((r) => r.list.length),
);
</script>

<template>
  <DetailPage type="kanji" :id="id" :found="!!kanji" :loading="isLoading" :failed="isError">
    <template v-if="kanji">
      <StrokeOrder :strokes="kanji.strokes" :literal="kanji.literal" />
      <div class="title">
        <h1>{{ kanji.han_viet?.toLocaleUpperCase("vi") ?? kanji.literal }}</h1>
        <span v-if="kanji.jlpt_level" class="tag level">{{ kanji.jlpt_level }}</span>
      </div>
      <div class="meaning">{{ kanji.meaning_vi || kanji.meaning_en }}</div>
      <div v-if="settings.showEnglish && kanji.meaning_vi && kanji.meaning_en" lang="en" class="muted">{{ kanji.meaning_en }}</div>

      <div v-for="r in readings" :key="r.label" class="readings">
        <span class="muted">{{ r.label }}</span>
        <div class="chips">
          <button v-for="x in r.list" :key="`${x.stem}.${x.oku}`" type="button" class="press chip" :aria-label="`Nghe ${x.spoken}`" @click="speak(x.spoken)">
            <span lang="ja">{{ x.stem }}<span v-if="x.oku" class="muted">({{ x.oku }})</span></span>
            <Icon name="speak" :size="16" class="muted" />
          </button>
        </div>
      </div>

      <dl v-if="kanji.radical || kanji.stroke_count">
        <template v-if="kanji.radical">
          <dt>Bộ thủ</dt>
          <dd><span lang="ja">{{ kanji.radicalChar }}</span> {{ kanji.radicalName }} (bộ số {{ kanji.radical }})</dd>
        </template>
        <template v-if="kanji.stroke_count">
          <dt>Số nét</dt>
          <dd>{{ kanji.stroke_count }}</dd>
        </template>
      </dl>

      <template v-if="kanji.words.length">
        <h2 class="h2">Từ có chữ <span lang="ja">{{ kanji.literal }}</span></h2>
        <div class="card list">
          <div v-for="w in allWords ? kanji.words : kanji.words.slice(0, WORDS)" :key="w.id" class="item">
            <RouterLink :to="`${base}/word/${w.id}`" class="press">
              <WordRow :headword="w.headword" :reading="w.reading_kana" :meaning="w.gloss" :english="!!w.gloss_is_en" />
            </RouterLink>
            <SpeakButton class="muted" :text="w.reading_kana" />
          </div>
        </div>
        <button v-if="kanji.words.length > WORDS" type="button" class="more" :aria-expanded="allWords" @click="allWords = !allWords">
          {{ allWords ? "Thu gọn" : "Xem thêm" }}<span v-if="!allWords" class="sr"> từ</span>
        </button>
      </template>
    </template>
  </DetailPage>
</template>

<style scoped>
.title { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
h1 { margin: 0; font-size: 30px; line-height: 1.2; font-weight: 700; }
.meaning { font-size: 19px; color: var(--text2); }
.readings { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 8px; margin-top: 10px; }
.readings > .muted { font-size: 15px; line-height: 44px; }
.meaning + .readings, .meaning + .muted + .readings { margin-top: 16px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border-radius: 10px; font-size: 19px; font-weight: 500; }
dl { margin: 16px 0 0; padding-top: 14px; border-top: 1px solid var(--line); display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 6px 8px; font-size: 15px; }
dt { color: var(--muted); }
dd { margin: 0; }
.item { display: flex; align-items: center; padding-right: 4px; }
.item > a { flex: 1; min-width: 0; }
.item > a:focus-visible { outline-offset: -2px; } /* .list cắt phần tràn ra ngoài */
</style>
