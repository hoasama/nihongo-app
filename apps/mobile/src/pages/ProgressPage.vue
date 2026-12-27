<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar, alertController, onIonViewWillEnter } from "@ionic/vue";
import { getActivity, getForecast, getLevelProgress, KNOWN_DAYS, listWeakItems, resetProgress } from "@nihongo/core/db/progress.repo";
import type { ItemType } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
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
  return a ? [[a.streak, "ngày liên tiếp"], [a.reviewedWeek, "thẻ đã học"], [a.newWeek, "mục mới"]] : [];
});
const days = computed(() => {
  if (!cards.value) return [];
  const { today, forecast } = cards.value;
  const max = Math.max(1, ...forecast);
  return forecast.map((n, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const name = (weekday: "short" | "long") => d.toLocaleDateString("vi", { weekday });
    return {
      n,
      short: i ? name("short").replace("Thứ ", "T") : "Hôm nay",
      long: i === 1 ? "ngày mai" : name("long").replace("Thứ", "thứ"),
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
        <div class="stats">
          <div v-for="[n, label] in stats" :key="label" class="card stat"><b>{{ n }}</b><span class="muted">{{ label }}</span></div>
        </div>
        <p class="note muted">Thẻ đã học và mục mới tính trong 7 ngày qua.</p>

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
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.stat { display: flex; flex-direction: column; padding: 12px 10px; font-size: 12px; }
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
