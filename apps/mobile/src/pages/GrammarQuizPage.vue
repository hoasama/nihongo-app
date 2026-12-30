<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { IonContent, IonFooter, IonHeader, IonPage, IonToolbar, useIonRouter } from "@ionic/vue";
import { getGrammarDetail, listGrammar } from "@nihongo/core/db/grammar.repo";
import { splitExplanation } from "@nihongo/core/grammar/pattern";
import { makeQuestion, type GrammarQuestion } from "@nihongo/core/grammar/quiz";
import type { GrammarDetail, Rating } from "@nihongo/core/shared/types";
import { useSpeak } from "../shared/useSpeak";
import { schedule } from "@nihongo/core/srs/scheduler";
import { useStudyQueue } from "@nihongo/core/srs/useStudyQueue";
import { getDb } from "../db/client";
import { settings } from "../shared/settings";
import Bloom from "../shared/Bloom.vue";
import Icon from "../shared/Icon.vue";
import SpeakButton from "../shared/SpeakButton.vue";

const ASK = { cloze: "Điền vào chỗ trống", pattern: "Câu này dùng mẫu nào?", meaning: "Mẫu nào có nghĩa này?" };

const { queue, current, done, loading, failed, remaining, left, grade, start } = useStudyQueue(getDb(), "grammar", 0);
const { speak } = useSpeak();
const router = useIonRouter();

const q = ref<GrammarQuestion & { grammar: GrammarDetail }>();
const chosen = ref<string | null>(); // undefined: chưa trả lời · null: không nhớ
const answered = computed(() => chosen.value !== undefined);
const right = computed(() => chosen.value === q.value?.answer);
const rating = computed<Rating>(() => (right.value ? "good" : "again"));
const position = computed(() => queue.value.length - remaining.value + 1);
// Mẫu trả lời sai được thêm lại vào cuối lượt, nên mẫu chỉ có một lần là đúng ngay.
const tally = computed(() => {
  const ids = queue.value.map((x) => x.card.id);
  return { total: new Set(ids).size, first: ids.filter((id) => ids.indexOf(id) === ids.lastIndexOf(id)).length };
});
const sentence = computed(() => q.value?.segs.map((s) => s.base).join("") ?? "");
const days = computed(() => {
  const { ease_factor, interval_days, repetitions, lapses } = current.value!.card;
  return schedule({ easeFactor: ease_factor, intervalDays: interval_days, repetitions, lapses }, "good", new Date()).state.intervalDays;
});

watch(current, async (item) => {
  q.value = undefined;
  chosen.value = undefined;
  if (!item) return;
  try {
    const grammar = (await getGrammarDetail(getDb(), item.card.item_id))!;
    q.value = { ...makeQuestion(grammar, await listGrammar(getDb(), grammar.jlpt_level!)), grammar };
  } catch (e) {
    console.error(e);
    failed.value = true;
  }
});

// "Không nhớ" và "Tiếp tục" thay nhau tại cùng một chỗ: bỏ qua lần chạm thứ hai của cú chạm đúp.
const DOUBLE_TAP_MS = 400;
let swappedAt = -DOUBLE_TAP_MS;
watch([q, chosen], () => (swappedAt = performance.now()), { flush: "sync" });
function ignoreDoubleTap(e: Event) {
  if (performance.now() - swappedAt < DOUBLE_TAP_MS) e.stopPropagation();
}

function answer(option: string | null) {
  if (answered.value) return;
  chosen.value = option;
  if (sentence.value && settings.autoSpeak) speak(sentence.value);
}
async function leave() {
  if (answered.value) await grade(rating.value); // đã trả lời rồi mới thoát thì vẫn tính
  if (router.canGoBack()) router.back();
  else router.navigate("/review", "back", "replace");
}
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div v-if="!done || left" class="bar">
          <button type="button" class="ico" aria-label="Dừng ôn" @click="leave"><Icon name="close" :size="20" /></button>
          <template v-if="current && !failed">
            <progress :value="position" :max="queue.length" aria-label="Tiến độ lượt ôn" />
            <span class="muted">{{ position }}/{{ queue.length }}</span>
          </template>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <p v-if="failed" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <div v-else-if="done" class="finish">
        <Bloom v-if="!left" :size="96" :fall="!!queue.length" />
        <Icon v-else name="done" :size="64" class="tick" />
        <h1>{{ left ? "Xong lượt này!" : "Xong ngữ pháp hôm nay" }}</h1>
        <p v-if="tally.total" class="muted">{{ tally.total }} mẫu · đúng ngay {{ tally.first }} mẫu</p>
        <p v-if="left || !tally.total" class="muted">{{ left ? `Còn ${left} thẻ cần ôn.` : "Ngữ pháp không còn thẻ nào cần ôn." }}</p>
      </div>
      <p v-else-if="loading || !q" class="empty">Đang tải…</p>
      <template v-else>
        <section class="card ask">
          <div class="top">
            <span class="muted">{{ ASK[q.kind] }}</span>
            <SpeakButton v-if="answered && sentence" :text="sentence" label="Nghe câu này" />
          </div>
          <p class="vi">{{ q.vi }}</p>
          <p v-if="sentence" lang="ja" class="jp"
            ><template v-for="(s, i) in q.segs" :key="i"
              ><span v-if="s.hl" class="blank" :class="{ shown: answered }"><template v-if="answered">{{ s.base }}</template><span v-else class="sr" lang="vi">chỗ trống</span></span
              ><ruby v-else-if="s.rt">{{ s.base }}<rt>{{ s.rt }}</rt></ruby
              ><template v-else>{{ s.base }}</template></template
          ></p>
        </section>

        <div class="options" role="group" aria-label="Lựa chọn">
          <button
            v-for="o in q.options" :key="o" type="button" lang="ja" :disabled="answered"
            :class="{ long: q.kind !== 'cloze', right: answered && o === q.answer, wrong: answered && o === chosen && !right }"
            @click="answer(o)"
          >{{ o }}</button>
        </div>

        <div aria-live="polite">
          <section v-if="answered" class="card why">
            <p class="result">{{ right ? "Đúng rồi!" : chosen === null ? "" : "Chưa đúng. " }}<template v-if="!right">Đáp án là <span lang="ja">{{ q.answer }}</span></template></p>
            <p><b lang="ja">{{ q.grammar.title }}</b> {{ q.grammar.meaning_vi }}</p>
            <p v-if="q.grammar.explanation_vi">{{ splitExplanation(q.grammar.explanation_vi)[0] }}</p>
            <RouterLink :to="`/review/grammar/${q.grammar.id}`" class="more link">Xem bài ngữ pháp<Icon name="next" :size="16" /></RouterLink>
          </section>
        </div>
      </template>
    </ion-content>

    <ion-footer v-if="!failed && (done || q)" class="ion-no-border">
      <div class="foot" @click.capture="ignoreDoubleTap">
        <button v-if="done && left" type="button" class="main-btn" @click="start">Ôn tiếp</button>
        <button v-else-if="done" type="button" class="main-btn" @click="leave">Về màn Hôm nay</button>
        <button v-else-if="!answered" type="button" class="more skip" @click="answer(null)">Không nhớ, xem đáp án</button>
        <template v-else>
          <p class="muted">{{ right ? `Gặp lại mẫu này sau ${days} ngày.` : "Câu này sẽ quay lại ở cuối phiên ôn." }}</p>
          <button type="button" class="main-btn" @click="grade(rating)">Tiếp tục</button>
        </template>
      </div>
    </ion-footer>
  </ion-page>
</template>

<style scoped>
p { margin: 0; }
.bar { display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 16px 0 6px; font-size: 15px; }
ion-content { --padding-top: 16px; --padding-bottom: 16px; }
.ask { padding: 12px 20px 24px; }
.top { display: flex; align-items: center; justify-content: space-between; min-height: 44px; margin-right: -12px; font-size: 15px; }
.vi { font-size: 17px; color: var(--text2); }
.jp { margin-top: 8px; font-size: calc(26px * var(--jp, 1)); line-height: 2; }
rt { font-size: 12px; color: var(--muted); }
.blank { display: inline-block; min-width: 74px; margin: 0 3px; min-height: 1.4em; line-height: 1.4; text-align: center; vertical-align: baseline; border-bottom: 2px solid var(--slot); }
.blank.shown { padding: 0 8px; border: 0; border-radius: 8px; background: var(--lv-bg); color: var(--lv-fg); font-weight: 700; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
.options button { min-height: 56px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); font-size: 20px; font-weight: 500; line-height: 1.3; }
.options .long { font-size: 16px; }
.options button:active { background: var(--line2); }
.options button:disabled { cursor: default; background: none; color: var(--muted); }
.options .right:disabled { border-color: var(--lv-fg); background: var(--lv-bg); color: var(--lv-fg); font-weight: 700; }
.options .wrong:disabled { border-color: var(--danger); color: var(--danger); }
.why { display: grid; gap: 6px; margin-top: 16px; padding: 16px 16px 8px; font-size: 15px; }
.result { font-size: 17px; font-weight: 700; }
.why b { margin-right: 4px; font-size: 17px; }
.link { display: flex; align-items: center; gap: 6px; font-weight: 600; }
.finish { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 100%; text-align: center; }
.finish h1 { margin: 12px 0 0; font-size: 28px; line-height: 1.3; font-weight: 700; }
.tick { color: var(--accent); }
.foot { padding: 12px 16px calc(16px + var(--ion-safe-area-bottom, 0px)); background: var(--bg); text-align: center; font-size: 15px; }
.foot .main-btn { min-height: 56px; margin-top: 8px; }
.skip { width: 100%; font-size: 17px; color: var(--text2); }
</style>
