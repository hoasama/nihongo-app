<script setup lang="ts">
import { computed, ref } from "vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  IonContent, IonFooter, IonHeader, IonItem, IonItemOption, IonItemOptions, IonItemSliding, IonPage, IonToolbar,
  onIonViewWillEnter, useIonRouter,
} from "@ionic/vue";
import { getDeckCounts, listDecks } from "@nihongo/core/db/srs.repo";
import { listBookmarksDetailed, removeBookmark, type BookmarkDetailed } from "@nihongo/core/db/user.repo";
import type { ItemType } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
import Icon from "../shared/Icon.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";
import WordRow from "../shared/WordRow.vue";
import { settings } from "../shared/settings";

const TABS: { type: ItemType; title: string }[] = [
  { type: "word", title: "Từ vựng" },
  { type: "kanji", title: "Kanji" },
  { type: "grammar", title: "Ngữ pháp" },
];
const router = useIonRouter();
const qc = useQueryClient();
const tab = ref<ItemType>("word");
const hide = ref(false);
const seen = ref(new Set<number>()); // các dòng đã mở nghĩa khi đang che

const { data, isError } = useQuery({ queryKey: ["bookmarks"], queryFn: () => listBookmarksDetailed(getDb()) });
const ofType = (t: ItemType) => data.value?.filter((b) => b.item_type === t) ?? [];
const options = computed(() => TABS.map((t) => ({ value: t.type, label: `${t.title} ${ofType(t.type).length}` })));
const items = computed(() => ofType(tab.value));

// Bộ thẻ "đã lưu" của loại đang xem (ngữ pháp không có flashcard).
const { data: decks, refetch } = useQuery({
  queryKey: ["srs-decks", "saved"],
  refetchOnWindowFocus: true,
  queryFn: async () => {
    const all = [...(await listDecks(getDb(), "vocab")), ...(await listDecks(getDb(), "kanji"))];
    return Promise.all(
      all
        .filter((d) => d.kind.startsWith("bookmarks_"))
        .map(async (d) => ({ ...d, ...(await getDeckCounts(getDb(), d.id, Number(settings.srsNewPerDay))) })),
    );
  },
});
onIonViewWillEnter(() => void refetch());
const deck = computed(() => decks.value?.find((d) => d.kind === (tab.value === "word" ? "bookmarks_vocab" : "bookmarks_kanji")));
const cards = computed(() => (deck.value ? deck.value.due + deck.value.newRemaining * 2 : 0)); // mục mới có 2 thẻ: Nhật → Việt và ngược lại

function toggleHide() {
  hide.value = !hide.value;
  seen.value.clear();
}
// Đang che: chạm lần đầu hiện nghĩa của dòng này, chạm lần nữa mới mở chi tiết.
function tap(b: BookmarkDetailed) {
  if (hide.value && !seen.value.has(b.id)) seen.value.add(b.id);
  else router.push(`/saved/${b.item_type}/${b.item_id}`);
}
async function remove(b: BookmarkDetailed) {
  await removeBookmark(getDb(), b.item_type, b.item_id);
  await Promise.all([
    qc.invalidateQueries({ queryKey: ["bookmarks"] }),
    qc.invalidateQueries({ queryKey: ["bookmarked", b.item_type, b.item_id] }),
    qc.invalidateQueries({ queryKey: ["srs-decks"] }),
  ]);
}
// Kanji có thể có hơn chục âm: hai âm đầu là đủ nhận ra.
const reading = (b: BookmarkDetailed) => (b.item_type === "kanji" ? b.reading?.split("、").slice(0, 2).join("、") : b.reading);
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <div class="head">
          <div class="head-row">
            <h1>Đã lưu</h1>
            <button type="button" class="ico" :class="{ on: hide }" :aria-pressed="hide" aria-label="Che nghĩa để tự nhớ" @click="toggleHide">
              <Icon :name="hide ? 'eyeOff' : 'eye'" :size="24" />
            </button>
          </div>
          <SegmentPicker v-model="tab" class="tabs" label="Loại mục" :options="options" />
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <template v-if="items.length">
        <p class="tip muted">Vuốt sang trái để bỏ lưu.</p>
        <div class="card list">
          <ion-item-sliding v-for="b in items" :key="b.id">
            <ion-item button :detail="false" lines="none" @click="tap(b)">
              <WordRow
                :headword="b.label ?? '—'"
                :reading="reading(b)"
                :han-viet="b.han_viet"
                :meaning="b.meaning"
                :english="!!b.meaning_is_en"
                :hidden="hide && !seen.has(b.id)"
              />
            </ion-item>
            <ion-item-options side="end">
              <ion-item-option @click="remove(b)"><Icon name="close" /><span class="sr">Bỏ lưu</span></ion-item-option>
            </ion-item-options>
          </ion-item-sliding>
        </div>
      </template>
      <p v-else-if="isError" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="data" class="empty">Chưa lưu mục nào. Mở một mục rồi bấm nút lưu ở góc trên.</p>
    </ion-content>

    <ion-footer v-if="items.length && deck && tab !== 'grammar'" class="ion-no-border">
      <div class="foot">
        <button type="button" class="main-btn" :disabled="!cards" @click="router.push(`/saved/session/${deck.id}`)">
          {{ cards ? `Ôn ${cards} thẻ hôm nay` : "Hôm nay đã ôn xong" }}
        </button>
      </div>
    </ion-footer>
  </ion-page>
</template>

<style scoped>
.on { color: var(--accent); }
.tabs { margin-bottom: 16px; }
ion-item { --padding-start: 0; --inner-padding-end: 0; --background: var(--panel); --background-activated: var(--line2); --background-activated-opacity: 1; font-size: 16px; }
ion-item-options { border: 0; }
ion-item-option { min-width: 72px; --background: var(--danger); --color: #ffffff; }
.tip { margin: 0 4px 8px; font-size: 14px; }
.foot { padding: 12px 16px 32px; /* nút Học nổi lấn lên 24px */ background: var(--bg); }
</style>
