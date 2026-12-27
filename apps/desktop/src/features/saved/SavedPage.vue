<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from "vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { RouterLink, useRouter } from "vue-router";
import { SearchOutlined } from "@antdv-next/icons";
import { getDb } from "../../db/client";
import { listBookmarksDetailed, restoreBookmark, type BookmarkDetailed } from "@nihongo/core/db/user.repo";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import { getKanjiDetail, getKanjiExample } from "@nihongo/core/db/kanji.repo";
import { getGrammarDetail } from "@nihongo/core/db/grammar.repo";
import { listDecks } from "@nihongo/core/db/srs.repo";
import { primaryPos } from "@nihongo/core/shared/pos";
import type { ItemType } from "@nihongo/core/shared/types";
import { useHistoryState } from "../../shared/useHistoryState";
import { useScrollToCurrent } from "../../shared/useScrollToCurrent";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import BookmarkButton from "../../shared/BookmarkButton.vue";
import GrammarStructure from "../grammar/GrammarStructure.vue";
import { highlightsOf } from "@nihongo/core/grammar/pattern";
import ExampleItem from "../../shared/ExampleItem.vue";
import StrokeOrder from "../kanji/StrokeOrder.vue";

const TABS: { type: ItemType; title: string }[] = [
  { type: "word", title: "Từ vựng" },
  { type: "kanji", title: "Kanji" },
  { type: "grammar", title: "Ngữ pháp" },
];

const router = useRouter();
const qc = useQueryClient();
const tab = ref<ItemType>("word");
const query = ref("");
const hideMeaning = ref(false);
const selectedId = ref<number | null>(null);
useHistoryState("saved", { tab, query, selectedId }); // xem chi tiết rồi quay lại vẫn đúng mục

const { data } = useQuery({
  queryKey: ["bookmarks"],
  queryFn: () => listBookmarksDetailed(getDb()),
});

const ofType = (t: ItemType) => data.value?.filter((b) => b.item_type === t) ?? [];
const tabOptions = computed(() =>
  TABS.map((t) => ({ value: t.type, label: `${t.title}  ${ofType(t.type).length}` })),
);

const items = computed(() => {
  const kw = query.value.trim().toLowerCase();
  const all = ofType(tab.value);
  if (!kw) return all;
  return all.filter((b) =>
    [b.label, b.reading, b.romaji, b.han_viet, b.meaning].some((s) =>
      s?.toLowerCase().includes(kw),
    ),
  );
});
const selected = computed(() => items.value.find((b) => b.id === selectedId.value));

watch(
  items,
  (list) => {
    if (!data.value) return; // chưa tải xong: giữ mục vừa khôi phục
    if (!list.some((b) => b.id === selectedId.value)) selectedId.value = list[0]?.id ?? null;
  },
  { immediate: true },
);

const listEl = ref<HTMLElement | null>(null);
useScrollToCurrent(listEl, data);

const { data: detail } = useQuery({
  queryKey: computed(() => ["saved-detail", selected.value?.item_type, selected.value?.item_id]),
  enabled: computed(() => !!selected.value),
  queryFn: async () => {
    const db = getDb();
    const b = selected.value!;
    if (b.item_type === "word") return { type: "word" as const, d: await getWordDetail(db, b.item_id) };
    if (b.item_type === "kanji") return { type: "kanji" as const, d: await getKanjiDetail(db, b.item_id) };
    return { type: "grammar" as const, d: await getGrammarDetail(db, b.item_id) };
  },
});

const { data: kanjiExample } = useQuery({
  queryKey: computed(() => ["kanji-example", selected.value?.item_id]),
  enabled: computed(() => selected.value?.item_type === "kanji"),
  queryFn: () => getKanjiExample(getDb(), selected.value!.item_id),
});

// Một câu ví dụ của mục đang xem.
const example = computed(() => {
  const v = detail.value;
  if (v?.type === "grammar") {
    const e = v.d?.examples[0];
    return e && { jp: e.jp, furigana: e.furigana, translation: e.vi, highlight: highlightsOf(v.d!.title) };
  }
  const s = v?.type === "kanji" ? kanjiExample.value : v?.d?.sentences[0];
  return s && { jp: s.jp_text, furigana: s.furigana, translation: s.translation_vi ?? s.translation_en };
});

// Hoàn tác bỏ lưu: giữ dòng vừa xoá 8 giây.
const UNDO_MS = 8000;
const undo = ref<BookmarkDetailed | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | undefined;
function onRemoved(b: BookmarkDetailed) {
  undo.value = b;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => (undo.value = null), UNDO_MS);
}
async function doUndo() {
  const b = undo.value;
  if (!b) return;
  clearTimeout(undoTimer);
  undo.value = null;
  await restoreBookmark(getDb(), b);
  qc.invalidateQueries({ queryKey: ["bookmarked", b.item_type, b.item_id] });
  await qc.invalidateQueries({ queryKey: ["bookmarks"] });
  selectedId.value = b.id;
}
onBeforeUnmount(() => clearTimeout(undoTimer));

// Deck "đã lưu" có sẵn (ensurePresetDecks) — flashcard ôn đúng các mục đang lưu.
const { data: savedDecks } = useQuery({
  queryKey: ["saved-decks"],
  queryFn: async () => [
    ...(await listDecks(getDb(), "vocab")),
    ...(await listDecks(getDb(), "kanji")),
  ].filter((d) => d.kind.startsWith("bookmarks_")),
});
const deckId = computed(() => {
  const kind = { word: "bookmarks_vocab", kanji: "bookmarks_kanji", grammar: null }[tab.value];
  return savedDecks.value?.find((d) => d.kind === kind)?.id;
});

const bigSize = (s: string) =>
  s.length <= 1 ? "text-8xl" : s.length <= 2 ? "text-6xl" : s.length <= 4 ? "text-4xl" : s.length <= 6 ? "text-2xl" : "text-xl";
const listSize = (s: string) =>
  s.length <= 2 ? "text-4xl" : s.length <= 4 ? "text-2xl" : "text-base";
const hideCls = computed(() => (hideMeaning.value ? "blur-sm hover:blur-none transition" : ""));
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="mb-5 flex shrink-0 items-center justify-between gap-3">
      <h2 class="text-2xl font-bold">Đã lưu</h2>
      <a-button
        v-if="deckId && ofType(tab).length > 0"
        type="primary"
        @click="router.push(`/review/session/${deckId}`)"
      >
        Ôn bằng flashcard
      </a-button>
    </header>

    <div class="mb-5 flex shrink-0 flex-wrap items-center gap-4">
      <a-segmented v-model:value="tab" :options="tabOptions" />
      <a-input
        v-model:value="query"
        allow-clear
        placeholder="Tìm: 夏, なつ, natsu, mùa hè"
        style="width: 320px"
      >
        <template #prefix><SearchOutlined class="text-muted" /></template>
      </a-input>
      <a-checkbox v-model:checked="hideMeaning">Che nghĩa để tự nhớ</a-checkbox>
    </div>

    <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-8">
      <!-- Cột trái: danh sách -->
      <ul ref="listEl" class="space-y-1 overflow-y-auto pr-1.5">
        <li v-if="data && items.length === 0" class="p-6 text-center text-sm text-muted">
          {{
            ofType(tab).length === 0
              ? "Chưa có mục nào. Bấm nút Lưu ở trang từ/kanji/ngữ pháp để lưu."
              : "Không tìm thấy mục phù hợp."
          }}
        </li>
        <li
          v-for="b in items"
          :key="b.id"
          :class="[
            'flex items-center gap-4 rounded-xl px-4 py-3 transition-colors',
            selectedId === b.id ? 'bg-panel' : 'hover:bg-panel/60',
          ]"
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-5 text-left"
            :aria-current="selectedId === b.id"
            @click="selectedId = b.id"
          >
            <span
              v-if="b.item_type !== 'grammar'"
              :class="['jp-write shrink-0 text-center leading-none text-accent', b.item_type === 'kanji' ? 'w-12' : 'w-24', listSize(b.label ?? '')]"
              >{{ b.label }}</span
            >
            <span class="min-w-0">
              <span class="block truncate">
                <span
                  :class="b.item_type === 'grammar' ? 'jp text-lg font-semibold text-accent' : 'jp'"
                  >{{ b.item_type === "grammar" ? b.label : b.reading }}</span
                >
                <span v-if="b.han_viet" class="ml-2 text-sm text-muted">{{ b.han_viet }}</span>
              </span>
              <span :class="['block truncate font-semibold', hideCls]">{{ b.meaning }}</span>
            </span>
          </button>
          <SpeakButton v-if="b.item_type !== 'grammar' && b.label" :text="(b.item_type === 'word' && b.reading) || b.label" />
          <BookmarkButton :item-type="b.item_type" :item-id="b.item_id" @removed="onRemoved(b)" />
        </li>
      </ul>

      <!-- Cột phải; key: đổi mục thì cuộn về đầu -->
      <div v-if="selected" :key="selected.id" class="n-card max-h-full self-start overflow-y-auto p-5">
        <div :class="['flex flex-wrap gap-5', selected.item_type === 'kanji' ? 'items-start' : 'items-center']">
          <StrokeOrder
            v-if="selected.item_type === 'kanji' && detail?.type === 'kanji' && detail.d"
            :key="selected.id"
            :strokes="detail.d.strokes"
            :literal="detail.d.literal"
            class="shrink-0"
            style="width: 9rem"
          />
          <div
            v-else-if="selected.item_type !== 'grammar'"
            class="relative grid h-34 min-w-34 max-w-full shrink-0 place-items-center border border-line px-2"
          >
            <span class="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
            <span class="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-line" />
            <span :class="['jp-write relative leading-none', bigSize(selected.label ?? '')]">{{
              selected.label
            }}</span>
          </div>
          <!-- basis-20: từ dài thì phần nghĩa xuống dòng thay vì bị ép hẹp -->
          <div class="min-w-0 flex-1 basis-20">
            <p v-if="selected.item_type === 'grammar'" class="jp n-title text-accent">
              {{ selected.label }}
            </p>
            <p v-else-if="selected.item_type !== 'kanji'" class="jp text-xl">{{ selected.reading }}</p>
            <p v-if="selected.han_viet" class="text-sm text-muted">{{ selected.han_viet }}</p>
            <p :class="['mt-2 text-xl font-bold', hideCls]">{{ selected.meaning }}</p>
          </div>
        </div>

        <template v-if="detail?.d">
          <dl class="mt-4 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm wrap-break-word">
            <template v-if="detail.type === 'word'">
              <template v-if="primaryPos(detail.d.senses[0]?.part_of_speech)">
                <dt class="text-muted">Từ loại</dt>
                <dd>{{ primaryPos(detail.d.senses[0]?.part_of_speech) }}</dd>
              </template>
              <template v-if="detail.d.senses.length > 1">
                <dt class="text-muted">Nghĩa khác</dt>
                <dd :class="hideCls">
                  {{ detail.d.senses.slice(1, 4).map((s) => s.gloss_vi || s.gloss_en).join("; ") }}
                </dd>
              </template>
            </template>
            <template v-else-if="detail.type === 'kanji'">
              <dt class="text-muted">Âm On</dt>
              <dd class="jp">{{ detail.d.on_readings ?? "—" }}</dd>
              <dt class="text-muted">Âm Kun</dt>
              <dd class="jp">{{ detail.d.kun_readings ?? "—" }}</dd>
              <dt class="text-muted">Số nét</dt>
              <dd>{{ detail.d.stroke_count ?? "—" }}</dd>
              <template v-if="detail.d.words[0]">
                <dt class="text-muted">Từ ghép</dt>
                <dd class="jp">{{ detail.d.words[0].headword }}（{{ detail.d.words[0].reading_kana }}）</dd>
              </template>
            </template>
            <template v-else>
              <template v-if="detail.d.structure">
                <dt class="text-muted">Cấu trúc</dt>
                <dd><GrammarStructure :structure="detail.d.structure" /></dd>
              </template>
              <template v-if="detail.d.explanation_vi">
                <dt class="text-muted">Giải thích</dt>
                <dd :class="hideCls">{{ detail.d.explanation_vi }}</dd>
              </template>
            </template>
          </dl>

          <ul v-if="example" class="mt-4 border-t border-line pt-4">
            <ExampleItem v-bind="example" :translation-class="hideCls" />
          </ul>
        </template>

        <RouterLink :to="`/${selected.item_type}/${selected.item_id}`" class="mt-4 inline-block text-sm text-accent">
          Xem chi tiết và ghi chú →
        </RouterLink>
      </div>
    </div>

    <div
      v-if="undo"
      role="status"
      class="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-xl bg-panel px-5 py-3 shadow-lg ring-1 ring-line"
    >
      <span>Đã bỏ lưu <span class="jp font-semibold">{{ undo.label ?? undo.reading }}</span></span>
      <a-button type="link" class="!p-0" @click="doUndo">Hoàn tác</a-button>
    </div>
  </div>
</template>
