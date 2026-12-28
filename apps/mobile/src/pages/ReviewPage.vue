<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { actionSheetController, IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { getActivity, getForecast, getLevelProgress } from "@nihongo/core/db/progress.repo";
import { getDeckCounts, listActiveLevels, listDecks, listUpcoming } from "@nihongo/core/db/srs.repo";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";
import LevelBar from "../shared/LevelBar.vue";
import { LEVEL_HINT, LEVELS, NEW_PER_DAY, NOUN } from "../shared/constants";

const CARDS_PER_MINUTE = 5; // ước chừng để báo thời gian ôn
const PARTS = [
  { type: "word", category: "vocab", label: "Từ vựng" },
  { type: "kanji", category: "kanji", label: "Kanji" },
  { type: "grammar", category: "grammar", label: "Ngữ pháp" },
] as const;

const added = ref<string[]>(JSON.parse(localStorage.getItem("today.added") ?? "[]")); // cấp tự thêm; cấp đã có thẻ thì luôn hiện
function setAdded(levels: string[]) {
  added.value = levels;
  localStorage.setItem("today.added", JSON.stringify(levels));
}
const { data, isError, refetch } = useQuery({
  queryKey: ["srs-decks", added],
  placeholderData: keepPreviousData,
  refetchOnWindowFocus: true, // số thẻ đến hạn đổi theo giờ, để app qua đêm vẫn đúng
  queryFn: async () => {
    const db = getDb();
    const all = (await Promise.all(PARTS.map((p) => listDecks(db, p.category)))).flat();
    const decks = await Promise.all(all.map(async (d) => ({ ...d, ...(await getDeckCounts(db, d.id, NEW_PER_DAY)) })));
    const active = await listActiveLevels(db);
    const levels = LEVELS.map((l) => l.value).filter((l) => active.includes(l) || added.value.includes(l));
    const plan = await Promise.all(levels.map(async (level) => {
      const progress = await getLevelProgress(db, level);
      const parts = await Promise.all(PARTS.map(async (part) => {
        const deck = decks.find((d) => d.level === level && d.category === part.category)!;
        return { ...part, deck, bar: progress.find((p) => p.type === part.type)!, next: await listUpcoming(db, deck, 3) };
      }));
      return { level, parts, started: active.includes(level) };
    }));
    const [, tomorrow] = await getForecast(db);
    return { decks, plan, latest: active[0] ?? levels[0], due: decks.reduce((n, d) => n + d.due, 0), tomorrow, ...(await getActivity(db)) };
  },
});
// Chưa học cấp nào: mới xem thử một cấp, quay lại danh sách cấp được. Đã thêm từ hai cấp thì bỏ từng cấp như thường.
const browsing = computed(() => !data.value?.plan.some((p) => p.started) && (data.value?.plan.length ?? 0) < 2);
const otherLevels = computed(() => LEVELS.map((l) => l.value).filter((l) => !data.value?.plan.some((p) => p.level === l)));
onIonViewWillEnter(() => void refetch());

// Tự mở cấp vừa học gần nhất, các cấp khác thu gọn; khối đã chạm thì theo người dùng tới khi đóng app.
const touched = ref<Record<string, boolean>>({});
const isOpen = (level: string) => touched.value[level] ?? level === data.value?.latest;

function add(level: string) {
  touched.value[level] = true;
  setAdded([...added.value, level]);
}

async function addLevel() {
  const sheet = await actionSheetController.create({
    header: "Học thêm cấp khác",
    buttons: [
      ...otherLevels.value.map((l) => ({ text: `${l} · ${LEVEL_HINT[l]}`, handler: () => add(l) })),
      { text: "Huỷ", role: "cancel" },
    ],
  });
  await sheet.present();
}
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div class="head">
          <div class="head-row">
            <h1>Hôm nay</h1>
            <RouterLink to="/review/progress" class="progress">Tiến độ</RouterLink>
          </div>
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <template v-if="data">
        <button v-if="browsing && data.plan.length" type="button" class="more back" @click="setAdded([])"><Icon name="prev" :size="16" />Chọn cấp khác</button>
        <section v-if="data.due" class="today">
          <p class="count"><b>{{ data.due }}</b> thẻ cần ôn hôm nay</p>
          <p class="sub">
            <template v-if="data.streak"><Icon name="flame" :size="16" />{{ data.streak }} ngày liên tiếp · </template>khoảng {{ Math.ceil(data.due / CARDS_PER_MINUTE) }} phút
          </p>
          <RouterLink to="/review/session/all" class="main-btn start">Ôn ngay</RouterLink>
        </section>
        <section v-else-if="!data.streak && browsing" class="today">
          <template v-if="data.plan.length">
            <p class="title">Bạn muốn học gì trước?</p>
            <p class="sub">Chưa biết chọn gì thì bắt đầu với từ vựng.</p>
          </template>
          <template v-else>
            <p class="title">Bắt đầu học thôi!</p>
            <p class="sub">Chọn cấp của bạn. Sau này thêm cấp khác được.</p>
          </template>
        </section>
        <section v-else class="today finished">
          <p class="title"><Icon name="done" :size="24" />{{ data.reviewedToday ? "Hôm nay ôn xong rồi" : "Hôm nay không có thẻ cần ôn" }}</p>
          <p v-if="data.reviewedToday || data.streak" class="sub">
            <template v-if="data.reviewedToday">Đã học {{ data.reviewedToday }} thẻ · </template><Icon name="flame" :size="16" />{{ data.streak }} ngày liên tiếp
          </p>
          <p v-if="data.tomorrow" class="sub">Ngày mai có {{ data.tomorrow }} thẻ</p>
        </section>

        <template v-if="data.plan.length">
          <div class="plan-head">
            <h2 class="h2">{{ browsing ? "Cấp này gồm" : "Đang học" }}</h2>
            <div v-if="!browsing" class="legend muted"><i class="known" />Đã thuộc <i class="learning" />Đang học</div>
          </div>
          <details v-for="{ level, parts, started } in data.plan" :key="level" class="card list level" :open="browsing || isOpen(level)">
            <summary class="press" @click.prevent="browsing || (touched[level] = !isOpen(level))"><h3>{{ level }}</h3><Icon v-if="!browsing" name="next" :size="16" class="muted" /></summary>
            <div v-for="{ type, label, deck, bar, next } in parts" :key="type" class="row">
              <div class="text">
                <LevelBar :label="label" :total="bar.total" :started="bar.started" :known="bar.known" />
                <p v-if="!next.length" class="muted">Đã học hết {{ level }}</p>
                <p v-else-if="type === 'grammar'" class="muted">Bài {{ next[0].lesson }}: <span lang="ja" class="next">{{ next[0].label }}</span></p>
                <template v-else>
                  <p class="muted">{{ deck.newRemaining ? `${deck.newRemaining} ${NOUN[type]} mới · ${deck.newRemaining * 2} thẻ` : "Đã học đủ hôm nay" }}</p>
                  <p class="muted">{{ deck.newRemaining ? "Sắp tới" : "Ngày mai" }}: <span lang="ja" class="next">{{ next.map((x) => x.label).join("、") }}</span></p>
                </template>
              </div>
              <RouterLink v-if="type === 'grammar' && next.length" :to="`/review/grammar/${next[0].id}`" class="go view" :aria-label="`Xem ngữ pháp ${level} bài ${next[0].lesson}`">Xem</RouterLink>
              <RouterLink v-else-if="deck.newRemaining" :to="`/review/session/${deck.id}?new`" class="go" :class="{ first: type === 'word' }" :aria-label="`Học ${deck.name}`">Học</RouterLink>
              <Icon v-else name="done" :size="24" class="ok" />
            </div>
            <button v-if="!started && !browsing" type="button" class="more remove" @click="setAdded(added.filter((l) => l !== level))">Bỏ {{ level }} khỏi màn này</button>
          </details>
          <button v-if="otherLevels.length && !browsing" type="button" class="more add-level" @click="addLevel">+ Học thêm cấp khác</button>
        </template>
        <template v-else>
          <h2 class="h2">Bạn đang ở đâu?</h2>
          <div class="card list" role="group" aria-label="Cấp JLPT">
            <button v-for="{ value } in LEVELS" :key="value" type="button" class="press row pick" @click="add(value)">
              <b>{{ value }}</b><span class="text">{{ LEVEL_HINT[value] }}</span>
              <Icon name="next" :size="16" class="muted" />
            </button>
          </div>
        </template>
      </template>
      <p v-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.progress { display: grid; place-items: center; min-height: 44px; padding: 0 4px; color: var(--accent); font-weight: 500; }
.today { padding: 16px; border-radius: 16px; background: var(--acc-bg); color: var(--acc-fg); }
.today p { margin: 0; }
.count { font-size: 17px; }
.count b { margin-right: 4px; font-size: 42px; line-height: 1.1; }
.title { display: flex; align-items: center; gap: 8px; font-size: 20px; font-weight: 600; }
.sub { margin-top: 4px; font-size: 14px; }
.sub svg { margin-right: 4px; vertical-align: -2px; }
.start { margin-top: 14px; }
.today.finished { background: var(--lv-bg); color: var(--lv-fg); }
.today .sub { margin-top: 4px; }
.plan-head { display: flex; align-items: baseline; justify-content: space-between; }
.legend { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.legend i { width: 10px; height: 10px; border-radius: 3px; }
.known { background: var(--btn); }
.learning { margin-left: 6px; background: var(--muted); }
.level + .level { margin-top: 10px; }
.level summary { display: flex; align-items: center; justify-content: space-between; min-height: 48px; padding: 0 16px; list-style: none; cursor: pointer; }
.level summary::-webkit-details-marker { display: none; }
.level[open] summary svg { transform: rotate(90deg); }
.level h3 { margin: 0; font-size: 18px; font-weight: 600; }
.level p { margin: 4px 0 0; }
.next { color: var(--text); }
.back { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.remove { display: block; width: 100%; }
.add-level { display: block; width: 100%; margin-top: 4px; }
.pick { width: 100%; text-align: left; }
.pick b { width: 26px; }
.row { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.row .muted { font-size: 14px; }
.go { display: grid; place-items: center; min-width: 64px; min-height: 44px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-weight: 600; }
.go.first { background: var(--btn); color: var(--on-btn); }
.go.view { background: transparent; border: 1px solid var(--line2); color: var(--text); }
.ok { width: 64px; color: var(--lv-fg); }
</style>
