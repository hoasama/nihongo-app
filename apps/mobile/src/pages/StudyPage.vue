<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { useRoute } from "vue-router";
import { IonContent, IonFooter, IonHeader, IonPage, IonToolbar, useIonRouter } from "@ionic/vue";
import { writtenForms } from "@nihongo/core/conjugation/conjugate";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import { hasCloze, highlightsOf } from "@nihongo/core/grammar/pattern";
import { parseReadings } from "@nihongo/core/shared/readings";
import type { ItemType, Rating } from "@nihongo/core/shared/types";
import { useSpeak } from "../shared/useSpeak";
import { schedule } from "@nihongo/core/srs/scheduler";
import { useStudyQueue, type QueueItem } from "@nihongo/core/srs/useStudyQueue";
import { getDb } from "../db/client";
import Bloom from "../shared/Bloom.vue";
import FuriganaText from "../shared/FuriganaText.vue";
import Icon from "../shared/Icon.vue";
import SpeakButton from "../shared/SpeakButton.vue";
import { NOUN } from "../shared/constants";
import { settings } from "../shared/settings";
import { useTab } from "../shared/useTab";

const GRADES: { rating: Rating; label: string }[] = [
  { rating: "again", label: "Lại" },
  { rating: "hard", label: "Khó" },
  { rating: "good", label: "Tốt" },
  { rating: "easy", label: "Dễ" },
];

const { base } = useTab();
const route = useRoute();
const newOnly = "new" in route.query; // nút "Học" ở màn Hôm nay; nút "Ôn" ở đó chỉ gồm thẻ đến hạn
const id = route.params.deckId as string; // id bộ thẻ, loại thẻ hoặc "all"
const { queue, current, done, loading, failed, remaining, left, revealed, grade, start } = useStudyQueue(
  getDb(), id === "all" ? null : Number(id) || (id as ItemType), base === "/review" && !newOnly ? 0 : Number(settings.srsNewPerDay), newOnly,
);
const { speak } = useSpeak();
const router = useIonRouter();

// Học thẻ mới: xem qua từng mục trước, chưa chấm điểm, rồi mới hỏi thẻ.
const intro = ref<QueueItem[]>([]);
const step = ref(0);
const viewing = computed(() => step.value < intro.value.length);
const ready = computed(() => !!intro.value.length && step.value === intro.value.length); // xem xong, báo sắp hỏi thẻ
const item = computed(() => (viewing.value ? intro.value[step.value] : current.value));
const open = computed(() => viewing.value || revealed.value); // đang hiện đủ nghĩa
watch(loading, () => {
  if (newOnly) intro.value = [...new Map(queue.value.map((q) => [q.card.item_id, q])).values()]; // mỗi mục có 1–2 thẻ
});

const c = computed(() => item.value?.content);
const noun = computed(() => (c.value?.itemType === "word" ? "Từ" : "Kanji"));
// Thẻ ngữ pháp: điền phần bị che trong câu ví dụ; mẫu không che được câu nào thì hỏi bằng nghĩa.
const sentence = computed(() => c.value?.exampleFurigana || c.value?.exampleJp || "");
const cloze = computed(() => c.value?.itemType === "grammar" && hasCloze(sentence.value, c.value.japanese));
const askVi = computed(() => c.value?.direction === "production" && !open.value);
// Từ vựng đọc theo kana (辛い: からい / つらい); kanji đọc âm đầu tiên (On trước), không để máy tự chọn On hay Kun.
const spoken = computed(() => (c.value?.itemType === "grammar" && c.value.exampleJp) || (c.value?.itemType === "word" && c.value.reading) || readings.value[0]?.list[0].spoken || c.value?.japanese || "");
// Loa đứng cuối dòng kana nếu dòng đó đang hiện, cuối mỗi dòng On / Kun với kanji, không thì cuối chữ chính. Mặt hỏi bằng nghĩa hay điền chỗ trống thì không có, kẻo lộ đáp án.
const kana = computed(() => (open.value && c.value?.itemType === "word" && c.value.reading !== c.value.japanese ? c.value.reading : null));
const size = computed(() => `${Math.max(32, Math.min(96, Math.floor(260 / (c.value?.japanese.length || 1))))}px`);
// Kanji: "On / Kun" tách thành hai dòng; chữ chỉ có một loại thì nhận ra nhờ On viết bằng katakana.
const readings = computed(() => c.value?.itemType !== "kanji" || !c.value.reading ? [] : c.value.reading.split(" / ").map((r, i) => (
  { label: i || /^[ぁ-ゖ-]/.test(r) ? "Kun" : "On", list: parseReadings(r).map((x) => ({ text: x.stem + (x.oku ? `(${x.oku})` : ""), spoken: x.spoken })) }
)));

// Từ đang học trong câu ví dụ, kể cả khi đã chia (食べる → 食べました).
const wordId = computed(() => (c.value?.itemType === "word" ? item.value!.card.item_id : 0));
const { data: word } = useQuery({
  queryKey: computed(() => ["word", wordId.value]),
  queryFn: () => getWordDetail(getDb(), wordId.value),
  enabled: computed(() => !!wordId.value),
});
const highlight = computed(() => c.value?.itemType === "grammar" ? highlightsOf(c.value.japanese) : (word.value ? writtenForms(word.value) : [c.value?.japanese ?? ""]));

// Các nút ở chân màn thay nhau tại cùng một chỗ, nên lần chạm thứ hai của một cú chạm đúp sẽ trúng nút khác: bỏ qua nó.
const DOUBLE_TAP_MS = 400;
let swappedAt = -DOUBLE_TAP_MS;
watch([current, revealed, step], () => (swappedAt = performance.now()), { flush: "sync" });
function ignoreDoubleTap(e: Event) {
  if (performance.now() - swappedAt < DOUBLE_TAP_MS) e.stopPropagation();
}

watch(item, () => viewing.value && settings.autoSpeak && speak(spoken.value));
const card = ref<HTMLElement>();
const FOLD_MS = 130;
// Thẻ là div vì bên trong có nút loa; bàn phím và trình đọc màn hình lật bằng nút "Hiện đáp án".
function flip() {
  if (viewing.value) return speak(spoken.value);
  const el = card.value!;
  if (el.getAnimations().length) return; // đang lật dở
  const show = !revealed.value;
  if (show && settings.autoSpeak) speak(spoken.value);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return void (revealed.value = show);
  // Mặt cũ khép lại, đổi mặt đúng lúc thẻ mỏng nhất, rồi mặt mới mở ra. Không dùng perspective: thẻ sẽ trông lệch khỏi trục giữa.
  const flat = { transform: "rotateY(0)" }, edge = { transform: "rotateY(90deg)" };
  const fold = el.animate([flat, edge], { duration: FOLD_MS, easing: "ease-in", fill: "forwards" });
  const at = current.value;
  setTimeout(async () => {
    if (current.value === at) revealed.value = show; // vừa chấm xong thì đã sang thẻ khác
    await nextTick();
    el.animate([edge, flat], { duration: 200, easing: "ease-out" });
    fold.cancel();
  }, FOLD_MS);
}
/** Bao lâu nữa gặp lại thẻ nếu chấm mức này. */
function nextTime(rating: Rating) {
  const { ease_factor, interval_days, repetitions, lapses } = current.value!.card;
  const { state } = schedule({ easeFactor: ease_factor, intervalDays: interval_days, repetitions, lapses }, rating, new Date());
  return state.intervalDays ? `${state.intervalDays} ngày` : "cuối lượt";
}
const leave = () => (router.canGoBack() ? router.back() : router.navigate(base, "back", "replace"));
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div v-if="!done || left" class="bar">
          <button type="button" class="ico" aria-label="Dừng ôn" @click="leave"><Icon name="close" :size="20" /></button>
          <span v-if="!loading && !failed && !done" aria-live="polite" class="muted">{{ viewing ? `${noun} mới ${step + 1}/${intro.length}` : `Còn ${remaining} thẻ` }}</span>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <p v-if="loading" class="empty">Đang tải…</p>
      <p v-else-if="failed" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <div v-else-if="done" class="finish">
        <Bloom v-if="!left" :size="96" :fall="!!queue.length" />
        <Icon v-else name="done" :size="64" class="tick" />
        <h1>{{ left ? "Xong lượt này!" : "Xong rồi!" }}</h1>
        <p class="muted">{{ left ? `Còn ${left} thẻ cần ôn.` : newOnly ? "Các thẻ này sẽ quay lại khi đến ngày ôn." : `${id === "all" ? "Hôm nay" : "Phần này"} không còn thẻ nào cần ôn.` }}</p>
      </div>
      <div v-else-if="ready && c" class="finish">
        <Icon name="done" :size="64" class="tick" />
        <h1>Xem xong {{ intro.length }} {{ NOUN[c.itemType] }} mới!</h1>
        <p class="muted">Giờ thử nhớ lại qua {{ remaining }} thẻ. Chấm thẻ rồi mới tính là đã học.</p>
      </div>
      <div v-else-if="c" ref="card" class="flash" @click="flip">
        <span v-if="c.level" class="tag level">{{ c.level }}</span>
        <template v-if="cloze">
          <div class="cloze">
            <FuriganaText :text="sentence" :highlight="highlight" :blank="!revealed" class="sentence" /><SpeakButton v-if="revealed" class="muted end" :text="spoken" label="Nghe lại" @click.stop />
          </div>
          <span class="tr">{{ c.exampleVi }}</span>
        </template>
        <span v-else-if="askVi" class="ask">{{ c.meaning }}</span>
        <span v-else lang="ja" class="jp" :style="{ fontSize: size }">{{ c.japanese }}<SpeakButton v-if="!kana && !readings.length && !(c.itemType === 'grammar' && c.exampleJp)" class="muted end" :text="spoken" label="Nghe lại" @click.stop /></span>
        <span v-if="!open" class="hint muted">Chạm để lật thẻ</span>
        <span v-else-if="cloze" class="example">
          <span lang="ja" class="reading">{{ c.japanese }}</span>
          <span class="tr">{{ c.meaning }}</span>
        </span>
        <template v-else>
          <span v-if="readings.length" class="readings">
            <template v-for="r in readings" :key="r.label">
              <span class="muted">{{ r.label }}</span>
              <span lang="ja"><template v-for="(x, i) in r.list" :key="i"><span class="one">{{ x.text }}<template v-if="i + 1 < r.list.length">、</template><SpeakButton v-else class="muted end" :text="r.list.map((y) => y.spoken).join('、')" :label="`Nghe âm ${r.label}`" @click.stop /></span><wbr /></template></span>
            </template>
          </span>
          <span v-else-if="kana" lang="ja" class="reading">{{ kana }}<SpeakButton class="muted end" :text="spoken" label="Nghe lại" @click.stop /></span>
          <span class="meaning">{{ c.meaning }}</span>
          <div v-if="c.exampleJp" class="example">
            <FuriganaText :text="sentence" :highlight="highlight" /><SpeakButton class="muted end" :text="c.exampleJp" label="Nghe câu ví dụ" @click.stop />
            <span :lang="c.exampleVi ? 'vi' : 'en'" class="tr">{{ c.exampleVi ?? c.exampleEn }}</span>
          </div>
        </template>
      </div>
    </ion-content>

    <ion-footer v-if="!loading && !failed" class="ion-no-border">
      <div class="foot" @click.capture="ignoreDoubleTap">
        <div v-if="viewing || ready" class="intro">
          <button type="button" class="more" :disabled="!step" @click="step--">{{ noun }} trước</button>
          <button type="button" class="main-btn" @click="step++">{{ ready ? "Bắt đầu ôn" : "Tiếp" }}</button>
        </div>
        <button v-else-if="done && left" type="button" class="main-btn" @click="start">Ôn tiếp</button>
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
.flash { position: relative; will-change: transform; cursor: pointer; user-select: none; -webkit-user-select: none; padding: 48px 24px; border-radius: 24px; background: var(--panel); } /* trên dưới 48px: thẻ dài không đè lên tag cấp */
.level { position: absolute; top: 16px; right: 16px; }
.jp { line-height: 1.1; font-weight: 500; overflow-wrap: anywhere; }
.ask { font-size: 34px; line-height: 1.3; font-weight: 600; }
.hint { margin-top: 24px; font-size: 15px; }
.reading { text-wrap: balance; font-size: 26px; color: var(--accent); }
.readings { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px 12px; align-items: baseline; margin: 8px 0; font-size: 20px; text-align: left; color: var(--accent); }
.readings > .muted { font-size: 14px; } /* hàng cách nhau 16px để hai nút loa 44px không chồng lên nhau */
.one { white-space: nowrap; }
.cloze { text-wrap: balance; }
.sentence :deep(*) { font-size: calc(24px * var(--jp, 1)); }
.sentence :deep(rt) { font-size: 12px; }
.meaning { font-size: 22px; font-weight: 600; }
.example { text-wrap: balance; width: 100%; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
.end { display: inline-grid; vertical-align: middle; margin: -12px -12px -12px -4px; } /* vùng chạm 44px mà không đẩy giãn dòng; text-wrap: balance giữ nút khỏi rớt một mình xuống dòng */
.tr { display: block; font-size: 15px; color: var(--text2); }
.tick { color: var(--accent); }
.finish h1 { margin: 12px 0 0; font-size: 28px; line-height: 1.3; font-weight: 700; }
.finish p { margin: 0; }
.foot { background: var(--bg); padding: 16px 16px calc(16px + var(--ion-safe-area-bottom, 0px)); }
.foot .main-btn, .grades { min-height: 56px; }
.intro { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.intro .more { border: 1px solid var(--line2); border-radius: 14px; color: var(--text); font-size: 17px; }
.intro .more:disabled { color: var(--muted); }
.grades { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.grades button { display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 14px; line-height: 1.3; }
.g { font-size: 16px; font-weight: 600; }
.t { font-size: 13px; }
.again { background: var(--acc-bg); color: var(--acc-fg); }
.hard { background: var(--pos-bg); color: var(--pos-fg); }
.good { background: var(--lv-bg); color: var(--lv-fg); }
.easy { background: var(--panel); color: var(--text); }
</style>
