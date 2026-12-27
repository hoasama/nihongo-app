<script setup lang="ts">
import { computed, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { useRoute } from "vue-router";
import { IonContent, IonFooter, IonHeader, IonPage, IonToolbar, useIonRouter } from "@ionic/vue";
import { writtenForms } from "@nihongo/core/conjugation/conjugate";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import { hasCloze, highlightsOf } from "@nihongo/core/grammar/pattern";
import { blankSegs, highlightSegs, parseFurigana } from "@nihongo/core/shared/furigana";
import type { Rating } from "@nihongo/core/shared/types";
import { useSpeak } from "@nihongo/core/shared/useSpeak";
import { schedule } from "@nihongo/core/srs/scheduler";
import { useStudyQueue } from "@nihongo/core/srs/useStudyQueue";
import { getDb } from "../db/client";
import FuriganaText from "../shared/FuriganaText.vue";
import Icon from "../shared/Icon.vue";
import { NEW_PER_DAY } from "../shared/constants";
import { useTab } from "../shared/useTab";

const GRADES: { rating: Rating; label: string }[] = [
  { rating: "again", label: "Lại" },
  { rating: "hard", label: "Khó" },
  { rating: "good", label: "Tốt" },
  { rating: "easy", label: "Dễ" },
];

const { base } = useTab();
const route = useRoute();
const newOnly = "new" in route.query; // nút "Học" ở tab Ôn tập; nút "Ôn" ở đó chỉ gồm thẻ đến hạn
const { current, done, loading, failed, remaining, left, revealed, grade, start } = useStudyQueue(
  getDb(), route.params.deckId === "all" ? null : Number(route.params.deckId), base === "/review" && !newOnly ? 0 : NEW_PER_DAY, newOnly,
);
const { speak } = useSpeak();
const router = useIonRouter();

const c = computed(() => current.value?.content);
// Thẻ ngữ pháp: điền phần bị che trong câu ví dụ; mẫu không che được câu nào thì hỏi bằng nghĩa.
const sentence = computed(() => c.value?.exampleFurigana || c.value?.exampleJp || "");
const cloze = computed(() => c.value?.itemType === "grammar" && hasCloze(sentence.value, c.value.japanese));
const askVi = computed(() => c.value?.direction === "production" && !revealed.value);
// Từ vựng đọc theo kana (辛い: からい / つらい); kanji có nhiều âm nên đọc chính chữ đó.
const spoken = computed(() => (c.value?.itemType === "grammar" && c.value.exampleJp) || (c.value?.itemType === "word" && c.value.reading) || c.value?.japanese || "");
const size = computed(() => `${Math.max(32, Math.min(96, Math.floor(300 / (c.value?.japanese.length || 1))))}px`);
const cardLabel = computed(() => {
  const v = c.value;
  if (!v) return "";
  if (cloze.value && !revealed.value)
    return `Điền chỗ trống: ${blankSegs(highlightSegs(parseFurigana(sentence.value), highlight.value)).map((s) => s.base).join("")} ${v.exampleVi}, chạm để lật`;
  return revealed.value
    ? `Mặt sau: ${[v.japanese, v.reading, v.meaning].filter(Boolean).join(", ")}`
    : `Thẻ ${askVi.value ? v.meaning : v.japanese}, chạm để lật`;
});

// Từ đang học trong câu ví dụ, kể cả khi đã chia (食べる → 食べました).
const wordId = computed(() => (c.value?.itemType === "word" ? current.value!.card.item_id : 0));
const { data: word } = useQuery({
  queryKey: computed(() => ["word", wordId.value]),
  queryFn: () => getWordDetail(getDb(), wordId.value),
  enabled: computed(() => !!wordId.value),
});
const highlight = computed(() => c.value?.itemType === "grammar" ? highlightsOf(c.value.japanese) : (word.value ? writtenForms(word.value) : [c.value?.japanese ?? ""]));

// Các nút ở chân màn thay nhau tại cùng một chỗ, nên lần chạm thứ hai của một cú chạm đúp sẽ trúng nút khác: bỏ qua nó.
const DOUBLE_TAP_MS = 400;
let swappedAt = -DOUBLE_TAP_MS;
watch([current, revealed], () => (swappedAt = performance.now()), { flush: "sync" });
function ignoreDoubleTap(e: Event) {
  if (performance.now() - swappedAt < DOUBLE_TAP_MS) e.stopPropagation();
}

function flip() {
  revealed.value = !revealed.value;
  if (revealed.value) speak(spoken.value);
}
/** Bao lâu nữa gặp lại thẻ nếu chấm mức này. */
function nextTime(rating: Rating) {
  const { ease_factor, interval_days, repetitions, lapses } = current.value!.card;
  const now = new Date();
  const { state, due } = schedule({ easeFactor: ease_factor, intervalDays: interval_days, repetitions, lapses }, rating, now);
  return state.intervalDays ? `${state.intervalDays} ngày` : `${Math.round((due.getTime() - now.getTime()) / 60000)} phút`;
}
const leave = () => (router.canGoBack() ? router.back() : router.navigate(base, "back", "replace"));
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div v-if="!done || left" class="bar">
          <button type="button" class="ico" aria-label="Dừng ôn" @click="leave"><Icon name="close" :size="20" /></button>
          <span v-if="!loading && !failed && !done" aria-live="polite" class="muted">Còn {{ remaining }} thẻ</span>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <p v-if="loading" class="empty">Đang tải…</p>
      <p v-else-if="failed" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <div v-else-if="done" class="finish">
        <Icon name="done" :size="64" class="tick" />
        <h1>{{ left ? "Xong lượt này!" : "Xong rồi!" }}</h1>
        <p class="muted">{{ left ? `Còn ${left} thẻ cần ôn.` : newOnly ? "Các thẻ này sẽ quay lại khi đến ngày ôn." : "Hôm nay không còn thẻ nào cần ôn." }}</p>
      </div>
      <button v-else-if="c" type="button" class="flash" :aria-label="cardLabel" @click="flip">
        <template v-if="cloze">
          <FuriganaText :text="sentence" :highlight="highlight" :blank="!revealed" class="sentence" />
          <span class="tr">{{ c.exampleVi }}</span>
        </template>
        <span v-else-if="askVi" class="ask">{{ c.meaning }}</span>
        <span v-else lang="ja" class="jp" :style="{ fontSize: size }">{{ c.japanese }}</span>
        <span v-if="!revealed" class="hint muted">Chạm để lật thẻ</span>
        <span v-else-if="cloze" class="example">
          <span lang="ja" class="reading">{{ c.japanese }}</span>
          <span class="tr">{{ c.meaning }}</span>
        </span>
        <template v-else>
          <span v-if="c.reading && c.reading !== c.japanese" lang="ja" class="reading">{{ c.reading }}</span>
          <span class="meaning">{{ c.meaning }}</span>
          <span v-if="c.exampleJp" class="example">
            <FuriganaText :text="sentence" :highlight="highlight" />
            <span :lang="c.exampleVi ? 'vi' : 'en'" class="tr">{{ c.exampleVi ?? c.exampleEn }}</span>
          </span>
        </template>
      </button>
    </ion-content>

    <ion-footer v-if="!loading && !failed" class="ion-no-border">
      <div class="foot" @click.capture="ignoreDoubleTap">
        <button v-if="done && left" type="button" class="main-btn" @click="start">Ôn tiếp</button>
        <button v-else-if="done" type="button" class="main-btn" @click="leave">{{ base === '/saved' ? "Về mục đã lưu" : "Về bộ thẻ" }}</button>
        <button v-else-if="!revealed" type="button" class="main-btn" @click="flip">Hiện đáp án</button>
        <div v-else class="grades">
          <button v-for="g in GRADES" :key="g.rating" type="button" :class="g.rating" @click="grade(g.rating)">
            <span class="g">{{ g.label }}</span>
            <span class="t">{{ nextTime(g.rating) }}</span>
          </button>
        </div>
      </div>
    </ion-footer>
  </ion-page>
</template>

<style scoped>
.bar { display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 10px; }
ion-content { --padding-top: 16px; --padding-bottom: 0; }
.flash, .finish { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 100%; text-align: center; }
.flash { padding: 24px; border-radius: 24px; background: var(--panel); }
.jp { line-height: 1.1; font-weight: 500; overflow-wrap: anywhere; }
.ask { font-size: 34px; line-height: 1.3; font-weight: 600; }
.hint { margin-top: 24px; font-size: 15px; }
.reading { font-size: 26px; color: var(--accent); }
.sentence :deep(*) { font-size: 24px; }
.sentence :deep(rt) { font-size: 12px; }
.meaning { font-size: 22px; font-weight: 600; }
.example { width: 100%; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
.tr { display: block; font-size: 15px; color: var(--text2); }
.tick { color: var(--accent); }
.finish h1 { margin: 12px 0 0; font-size: 28px; line-height: 1.3; font-weight: 700; }
.finish p { margin: 0; }
.foot { background: var(--bg); padding: 16px 16px calc(16px + var(--ion-safe-area-bottom, 0px)); }
.foot .main-btn, .grades { min-height: 56px; }
.grades { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.grades button { display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 14px; line-height: 1.3; }
.g { font-size: 16px; font-weight: 600; }
.t { font-size: 13px; }
.again { background: var(--acc-bg); color: var(--acc-fg); }
.hard { background: var(--pos-bg); color: var(--pos-fg); }
.good { background: var(--lv-bg); color: var(--lv-fg); }
.easy { background: var(--panel); color: var(--text); }
</style>
