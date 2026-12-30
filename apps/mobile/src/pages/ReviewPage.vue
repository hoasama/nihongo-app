<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { IonContent, IonHeader, IonPage, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { getActivity, getForecast, getLevelProgress, getTodayByType } from "@nihongo/core/db/progress.repo";
import { getDeckCounts, listActiveLevels, listDecks, listUpcoming } from "@nihongo/core/db/srs.repo";
import { getDb } from "../db/client";
import Bloom from "../shared/Bloom.vue";
import Flower from "../shared/Flower.vue";
import Icon from "../shared/Icon.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import { LEVEL_HINT, LEVELS, NOUN } from "../shared/constants";
import { minutesPerNew, settings } from "../shared/settings";

// Ước chừng để báo thời gian: thẻ ôn mỗi phút.
const CARDS_PER_MINUTE = 5;
const DATE = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long" });
const WEEKDAY = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });
/** Ngày gần nhất có thẻ trong 7 ngày tới, vd "22 thẻ vào thứ Năm". */
function nextReview(forecast: number[]) {
  const day = forecast.findIndex((n, i) => i > 0 && n > 0);
  if (day < 0) return "";
  const date = new Date();
  date.setDate(date.getDate() + day);
  return `${forecast[day]} thẻ vào ${day === 1 ? "ngày mai" : WEEKDAY.format(date).replace("Thứ", "thứ")}`;
}
const PARTS = [
  { type: "word", category: "vocab", label: "Từ vựng" },
  { type: "kanji", category: "kanji", label: "Kanji" },
  { type: "grammar", category: "grammar", label: "Ngữ pháp" },
] as const;

const picked = ref(""); // cấp tự chọn, tới khi đóng app; chưa chọn thì theo cấp học gần nhất
const chosen = computed(() => (settings.srsLevels ? settings.srsLevels.split(",") : [])); // cấp đang học trong Cài đặt; rỗng: chưa chọn
const wanted = computed(() => (chosen.value.length && !chosen.value.includes(picked.value) ? "" : picked.value));
const { data, isError, refetch } = useQuery({
  queryKey: ["srs-decks", wanted, chosen],
  placeholderData: keepPreviousData,
  refetchOnWindowFocus: true, // số thẻ đến hạn đổi theo giờ, để app qua đêm vẫn đúng
  queryFn: async () => {
    const db = getDb();
    const active = await listActiveLevels(db);
    const level = wanted.value || (chosen.value.length ? [...active, ...chosen.value].find((l) => chosen.value.includes(l)) : active[0]);
    const progress = level ? await getLevelProgress(db, level) : [];
    const parts = await Promise.all((level ? PARTS : []).map(async (part) => {
      const deck = (await listDecks(db, part.category)).find((d) => d.level === level)!;
      const { newRemaining } = await getDeckCounts(db, deck.id, Number(settings.srsNewPerDay));
      return { ...part, deck, newRemaining, total: progress.find((p) => p.type === part.type)!.total, next: (await listUpcoming(db, deck, 1))[0] };
    }));
    const byType = await getTodayByType(db);
    const today = PARTS.flatMap(({ type, label }) => byType.filter((t) => t.type === type).map((t) => ({ ...t, label })));
    return { active, level, parts, today, date: DATE.format(new Date()), due: today.reduce((n, t) => n + t.due, 0), upcoming: nextReview(await getForecast(db)), ...(await getActivity(db)) };
  },
});
onIonViewWillEnter(() => void refetch());

const level = computed({ get: () => wanted.value || data.value?.level || "", set: (v) => (picked.value = v) });
const levels = computed(() => LEVELS.filter((l) => !chosen.value.length || chosen.value.includes(l.value)).map((l) => ({ ...l, mark: data.value?.active.includes(l.value) ? "đang học" : undefined })));
// Chỉ một loại có thẻ thì ôn riêng trùng với nút "Bắt đầu ôn": nút đó mở thẳng phiên của loại ấy.
const due = computed(() => data.value?.today.filter((t) => t.due) ?? []);
const split = computed(() => due.value.length > 1);
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div class="head">
          <div class="head-row">
            <div>
              <h1>Hôm nay</h1>
              <p class="date muted">{{ data?.date }}</p>
            </div>
            <div class="actions">
              <RouterLink v-if="data" to="/review/progress" class="progress" :aria-label="`Chuỗi ${data.streak} ngày học liên tiếp, xem tiến độ`">
                <span class="streak"><Flower :size="18" />{{ data.streak }}</span>
              </RouterLink>
              <RouterLink to="/review/settings" class="ico settings" aria-label="Cài đặt"><Icon name="settings" /></RouterLink>
            </div>
          </div>
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <template v-if="data">
        <section v-if="data.due" class="card today">
          <p class="count"><b>{{ data.due }}</b> thẻ cần ôn</p>
          <p class="sub">Khoảng {{ Math.ceil(data.due / CARDS_PER_MINUTE) }} phút</p>
          <RouterLink :to="`/review/session/${split ? 'all' : due[0].type}`" class="main-btn start">Bắt đầu ôn</RouterLink>
          <div class="parts">
            <p v-if="split" class="or muted">Hoặc ôn riêng từng mảng</p>
            <component :is="split && t.due ? RouterLink : 'div'" v-for="t in data.today" :key="t.type" :to="split && t.due ? `/review/session/${t.type}` : undefined" class="part">
              <span>{{ t.label }}</span>
              <span v-if="t.due" class="state">{{ t.due }} thẻ<Icon v-if="split" name="next" :size="16" class="muted" /></span>
              <span v-else-if="t.reviewed" class="state ok"><Icon name="check" :size="16" />Đã ôn xong</span>
              <span v-else class="muted">Không có thẻ</span>
            </component>
          </div>
        </section>
        <section v-else-if="!data.streak && !data.active.length" class="card today">
          <template v-if="data.level">
            <p class="title">Bạn muốn học gì trước?</p>
            <p class="sub">Chưa biết chọn gì thì bắt đầu với từ vựng.</p>
          </template>
          <template v-else>
            <p class="title">Bắt đầu học thôi!</p>
            <p class="sub">Chọn cấp của bạn. Sau này đổi cấp khác được.</p>
          </template>
        </section>
        <section v-else class="card today finished">
          <Bloom v-if="data.reviewedToday" :size="48" />
          <span v-else class="tick"><Icon name="check" :size="20" /></span>
          <div>
            <p class="title">{{ data.reviewedToday ? "Đã ôn xong hôm nay" : "Hôm nay không có thẻ cần ôn" }}</p>
            <p v-if="data.upcoming" class="sub">Lượt tới: {{ data.upcoming }}</p>
          </div>
        </section>

        <template v-if="data.level">
          <div class="new-head">
            <h2 class="h2">Học mới{{ levels.length === 1 ? ` ${data.level}` : "" }}</h2>
            <span v-if="levels.length > 1 && data.active.length" class="legend muted" aria-hidden="true">Đang học</span>
          </div>
          <SegmentPicker v-if="levels.length > 1" v-model="level" label="Cấp JLPT" :options="levels" />
          <div class="card list level">
            <div v-for="{ type, label, deck, newRemaining, total, next } in data.parts" :key="type" class="row">
              <div class="text">
                <span class="name">{{ label }}</span>
                <span class="muted">
                  <template v-if="!data.active.includes(data.level)">{{ total }} {{ NOUN[type] }} · </template>
                  <template v-if="!next">Đã học hết {{ data.level }}</template>
                  <template v-else-if="type === 'grammar'">Bài {{ next.lesson }} · <span lang="ja">{{ next.label }}</span></template>
                  <template v-else-if="newRemaining">{{ newRemaining }} {{ NOUN[type] }} mới · khoảng {{ Math.ceil(newRemaining * minutesPerNew[type]) }} phút</template>
                  <template v-else>Đã học đủ hôm nay</template>
                </span>
              </div>
              <RouterLink v-if="type === 'grammar' && next" :to="`/review/grammar/${next.id}`" class="go" :aria-label="`Học ngữ pháp ${data.level} bài ${next.lesson}`">Học</RouterLink>
              <RouterLink v-else-if="newRemaining" :to="`/review/session/${deck.id}?new`" class="go" :aria-label="`Học ${deck.name}`">Học</RouterLink>
              <Icon v-else name="done" :size="24" class="ok" />
            </div>
          </div>
          <p v-if="data.due" class="tip muted">Ôn hết thẻ cũ trước rồi hãy học mới, để thẻ không dồn sang ngày mai.</p>
        </template>
        <template v-else>
          <h2 class="h2">Bạn đang ở đâu?</h2>
          <div class="card list" role="group" aria-label="Cấp JLPT">
            <button v-for="{ value } in LEVELS" :key="value" type="button" class="press row pick" @click="picked = value">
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
.head h1 { font-size: 28px; }
.date { margin: 0; min-height: 21px; font-size: 14px; }
.actions { display: flex; align-items: center; margin-right: -10px; }
.streak { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 16px; background: var(--panel); font-size: 15px; font-weight: 600; }
.progress { display: flex; align-items: center; min-height: 44px; padding: 0 4px; } /* vùng chạm 44px quanh viên 32px */
.progress:active .streak { background: var(--line); }
.settings { color: var(--muted); }
.today { padding: 20px; }
.today p { margin: 0; }
.count { font-size: 18px; font-weight: 600; }
.count b { margin-right: 4px; font-size: 52px; line-height: 1; font-weight: 700; color: var(--accent); }
.title { font-size: 20px; font-weight: 600; }
.finished { display: flex; align-items: center; gap: 14px; }
.tick { flex: none; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: var(--lv-bg); color: var(--lv-fg); }
.today .sub { margin-top: 4px; font-size: 15px; color: var(--muted); }
.start { margin-top: 16px; }
.parts { margin-top: 14px; padding-top: 8px; border-top: 1px solid var(--line); font-size: 15px; }
.or { padding: 4px 0 2px; font-size: 13px; }
.part { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
.state { display: flex; align-items: center; gap: 8px; }
.state.ok { font-weight: 600; }
.ok { color: var(--lv-fg); }
.h2 { font-size: 20px; font-weight: 700; }
.new-head { display: flex; align-items: baseline; justify-content: space-between; }
.legend { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.legend::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); } /* như dấu chấm trên tab cấp */
.level { margin-top: 10px; }
.tip { margin: 10px 4px 0; font-size: 14px; }
.pick { width: 100%; text-align: left; }
.pick b { width: 26px; }
.row { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 16px; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { font-weight: 600; }
.row .muted { font-size: 14px; }
.go { display: grid; place-items: center; min-width: 66px; min-height: 44px; border-radius: 12px; background: var(--acc-bg); color: var(--acc-fg); font-weight: 600; }
.row > .ok { width: 66px; }
</style>
