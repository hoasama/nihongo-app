<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar, alertController, onIonViewWillEnter } from "@ionic/vue";
import { getActivity, getForecast, getLevelProgress, KNOWN_DAYS, listWeakItems, resetProgress } from "@nihongo/core/db/progress.repo";
import type { ItemType } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
import Flower from "../shared/Flower.vue";
import LevelBar from "../shared/LevelBar.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVELS, NOUN } from "../shared/constants";

const LABEL = { word: "Từ vựng", kanji: "Kanji", grammar: "Ngữ pháp" };
const level = ref("N5");
const { data: bars, isError: barsFailed, isPlaceholderData: barsOld, refetch: refetchBars } = useQuery({
  queryKey: ["progress", level],
  queryFn: () => getLevelProgress(getDb(), level.value),
  placeholderData: (old) => old, // đổi cấp: giữ thanh cũ tới khi có số mới, khỏi nháy
});
const { data: cards, isError: cardsFailed, refetch: refetchCards } = useQuery({
  queryKey: ["progress-cards"],
  refetchOnWindowFocus: true, // để app qua đêm vẫn đúng ngày
  queryFn: async () => ({
    today: new Date().setHours(0, 0, 0, 0), // để sang ngày mới thì tên thứ đổi theo, kể cả khi số thẻ y nguyên
    activity: await getActivity(getDb()),
    forecast: await getForecast(getDb()),
    weak: await listWeakItems(getDb()),
  }),
});
onIonViewWillEnter(() => {
  void refetchBars();
  void refetchCards();
});

const qc = useQueryClient();
const learned = computed(() => bars.value?.filter((b) => b.started) ?? []);
async function askReset() {
  const lv = level.value;
  const alert = await alertController.create({
    header: `Học lại ${lv} từ đầu?`,
    message: "Chọn phần bạn muốn học lại. Tiến độ cũ sẽ mất, kể cả của các mục đã lưu.",
    inputs: learned.value.map((b) => ({
      type: "checkbox",
      value: b.type,
      label: `${LABEL[b.type]} · ${b.started} ${b.type === "kanji" ? "chữ" : NOUN[b.type]}`,
    })),
    buttons: [
      { text: "Huỷ", role: "cancel" },
      { text: "Học lại", role: "destructive", handler: (types: ItemType[]) => {
        if (!types.length) return false; // chưa chọn phần nào: giữ hộp thoại
        // Tab khác cũng đang giữ số thẻ và dấu "Đã học": đọc lại hết.
        void resetProgress(getDb(), lv, types).then(() => qc.invalidateQueries());
      } },
    ],
  });
  await alert.present();
}

const stats = computed(() => {
  const a = cards.value?.activity;
  return a ? [[a.reviewedWeek, "thẻ đã học trong 7 ngày"], [a.newWeek, "mục mới trong 7 ngày"]] : [];
});
/** Tên của ngày cách hôm nay i ngày. */
function dayName(i: number, weekday: "short" | "long") {
  const d = new Date(cards.value!.today);
  d.setDate(d.getDate() + i);
  return d.toLocaleDateString("vi", { weekday });
}
const shortName = (i: number) => (i ? dayName(i, "short").replace("Thứ ", "T") : "Hôm nay");
const TWIG_Y = [4.9, 1.7, 1.0, 3.5, 2.7, -3.4, -4.5]; // px: đường cành (.twig) lệch khỏi giữa ô tại từng cột; đổi nét vẽ thì tính lại
// Cành hoa 7 ngày qua: ngày có học thì nở, hôm nay chưa học thì còn là nụ.
const branch = computed(() => cards.value?.activity.week.map((studied, i) => ({ studied, today: i === 6, short: shortName(i - 6) })) ?? []);
const days = computed(() => {
  if (!cards.value) return [];
  const { forecast } = cards.value;
  const max = Math.max(1, ...forecast);
  return forecast.map((n, i) => {
    return {
      n,
      short: shortName(i),
      long: i === 1 ? "ngày mai" : dayName(i, "long").replace("Thứ", "thứ"),
      height: `${(n / max) * 64}px`,
    };
  });
});
const nextDay = computed(() => days.value.slice(1).find((d) => d.n));
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/review" text="Hôm nay" /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar><div class="head"><div class="head-row"><h1>Tiến độ</h1></div></div></ion-toolbar>
    </ion-header>
    <ion-content>
      <p v-if="barsFailed || cardsFailed" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <template v-else-if="cards && bars">
        <section class="card streak">
          <h2><b>{{ cards.activity.streak }}</b> ngày học liên tiếp</h2>
          <span v-if="cards.activity.best > cards.activity.streak" class="muted best">Kỷ lục {{ cards.activity.best }} ngày</span>
          <div class="branch">
            <svg class="twig" aria-hidden="true" viewBox="0 0 326 36" preserveAspectRatio="none"><path d="M-4 22C40 26 70 16 116 19S200 24 240 17S300 14 330 15" vector-effect="non-scaling-stroke" /></svg>
            <ol>
              <li v-for="(d, i) in branch" :key="d.short" :class="{ today: d.today }">
                <span class="slot" :style="{ transform: `translateY(${TWIG_Y[i]}px)` }">
                  <Flower v-if="d.studied" :size="30" />
                  <svg v-else-if="d.today" class="bud" aria-hidden="true" width="22" height="22" viewBox="-12 -12 24 24"><path d="M0 -9C3.6 -6 3.8 -1 0 2C-3.8 -1 -3.6 -6 0 -9Z" /><path class="cup" d="M-3.4 0.6C-2 3.4 2 3.4 3.4 0.6" /></svg>
                  <i v-else />
                </span>
                {{ d.short }}<span class="sr">{{ d.studied ? "đã học" : "chưa học" }}</span>
              </li>
            </ol>
          </div>
          <p v-if="!cards.activity.reviewedToday">Học hoặc ôn hôm nay để nụ cuối cùng nở.</p>
        </section>
        <div class="stats">
          <div v-for="[n, label] in stats" :key="label" class="card stat"><b>{{ n }}</b><span class="muted">{{ label }}</span></div>
        </div>

        <section class="card plan">
          <h2 class="h2">Lịch ôn 7 ngày</h2>
          <p>
            {{ days[0].n ? `Hôm nay có ${days[0].n} thẻ đến hạn.` : "Hôm nay không có thẻ đến hạn." }}
            <b v-if="nextDay">{{ nextDay.n }} thẻ vào {{ nextDay.long }}.</b>
          </p>
          <ol class="week">
            <li v-for="d in days" :key="d.short">
              <template v-if="d.n"><b>{{ d.n }}</b><i aria-hidden="true" :style="{ height: d.height }" /></template>
              <span v-else class="muted">–</span>
              <span class="day">{{ d.short }}</span>
            </li>
          </ol>
        </section>

        <div class="title">
          <h2 class="h2">Theo mảng</h2>
          <div class="legend muted"><i class="known" />Đã thuộc <i class="learning" />Đang học</div>
        </div>
        <SegmentPicker v-model="level" class="levels" label="Cấp JLPT" :options="LEVELS" />
        <div class="card list">
          <LevelBar v-for="b in bars" :key="b.type" class="level" :label="LABEL[b.type]" :total="b.total" :started="b.started" :known="b.known" />
        </div>
        <p class="note muted">Đã thuộc: khoảng ôn từ {{ KNOWN_DAYS }} ngày trở lên.</p>
        <button v-if="learned.length" type="button" class="reset" :disabled="barsOld" @click="askReset">Học lại {{ level }} từ đầu</button>

        <template v-if="cards.weak.length">
          <h2 class="h2">Hay quên</h2>
          <div class="card list">
            <RouterLink v-for="w in cards.weak" :key="`${w.item_type}${w.item_id}`" :to="`/review/${w.item_type}/${w.item_id}`" class="press weak">
              <span class="text">
                <span lang="ja" class="label">{{ w.label }}</span>
                <span class="clamp muted">{{ w.meaning }}</span>
              </span>
              <span class="muted times">Quên {{ w.lapses }} lần</span>
            </RouterLink>
          </div>
        </template>
      </template>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.streak { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 8px; padding: 16px 16px 12px; }
.streak h2 { margin: 0; font-size: 15px; font-weight: 600; }
.streak h2 b { margin-right: 4px; font-size: 26px; line-height: 1.2; }
.streak p { margin: 8px 0 0; font-size: 14px; color: var(--text2); }
.best { font-size: 13px; }
.branch { position: relative; width: 100%; margin-top: 10px; }
.branch ol { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); margin: 0; padding: 0; list-style: none; }
.branch li { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12px; white-space: nowrap; color: var(--muted); }
.branch .today { font-size: 11px; font-weight: 700; color: var(--text); }
.slot { display: grid; place-items: center; height: 36px; }
.slot i { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.twig { position: absolute; top: 0; left: 0; width: 100%; height: 36px; fill: none; stroke: var(--line2); stroke-width: 3; stroke-linecap: round; }
.bud { fill: var(--acc-bg); stroke: var(--accent); stroke-width: 1.4; }
.cup { fill: none; stroke: var(--lv-fg); stroke-width: 1.6; stroke-linecap: round; }
.stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.stat { display: flex; flex-direction: column; padding: 12px; font-size: 13px; }
.stat b { font-size: 26px; line-height: 1.2; }
.note { margin: 6px 0 0; font-size: 12px; }
.plan { margin-top: 12px; padding: 16px; }
.plan .h2 { margin: 0 0 2px; }
.plan p { margin: 0; font-size: 15px; }
.plan p b { color: var(--lv-fg); }
.week { display: flex; margin: 12px 0 0; padding: 0; list-style: none; }
.week li { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; font-size: 14px; }
.week i { width: 32px; min-height: 2px; margin-top: 4px; border-radius: 6px 6px 0 0; background: var(--lv-fg); }
.day { width: 100%; margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--line); text-align: center; font-size: 13px; line-height: 18px; white-space: nowrap; }
.week li:first-child .day { font-weight: 600; }
.title { display: flex; align-items: baseline; justify-content: space-between; }
.legend { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.legend i { width: 10px; height: 10px; border-radius: 3px; }
.known { background: var(--btn); }
.learning { margin-left: 6px; background: var(--muted); }
.levels { margin-bottom: 8px; }
.reset { display: block; min-height: 44px; margin: 4px auto 0; padding: 0 16px; color: var(--danger); font-weight: 500; }
.level { padding: 12px 16px 14px; }
.weak { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.label { font-size: 18px; font-weight: 600; color: var(--accent); }
.clamp { font-size: 15px; }
.times { flex: none; font-size: 14px; }
</style>
