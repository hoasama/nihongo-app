<script setup lang="ts">
import { computed } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { useRoute, RouterLink } from "vue-router";
import { LeftOutlined, RightOutlined } from "@antdv-next/icons";
import { getDb } from "../../db/client";
import { getKanjiDetail, listByLevel } from "@nihongo/core/db/kanji.repo";
import { useBack } from "../../shared/useBack";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import BookmarkButton from "../../shared/BookmarkButton.vue";
import NoteEditor from "../../shared/NoteEditor.vue";
import LevelTag from "../../shared/LevelTag.vue";
import { gradeLabel } from "./gradeLabel";
import StrokeOrder from "./StrokeOrder.vue";

const route = useRoute();
const { label: backLabel, goBack } = useBack({ path: "/kanji", label: "Danh sách kanji" });
// computed: bấm kanji trước/sau chỉ đổi :id, component được giữ lại.
const kanjiId = computed(() => Number(route.params.id));
const { data, isLoading } = useQuery({
  queryKey: computed(() => ["kanji", kanjiId.value]),
  queryFn: () => getKanjiDetail(getDb(), kanjiId.value),
});

// Kanji trước/sau theo đúng thứ tự danh sách cùng cấp ở trang Kanji.
const level = computed(() => data.value?.jlpt_level ?? null);
const { data: siblings } = useQuery({
  queryKey: computed(() => ["kanji-level", level.value]),
  queryFn: () => listByLevel(getDb(), level.value!),
  enabled: computed(() => !!level.value),
});
const idx = computed(() => siblings.value?.findIndex((k) => k.id === kanjiId.value) ?? -1);
const prev = computed(() => (idx.value > 0 ? siblings.value![idx.value - 1] : null));
const next = computed(() => (idx.value >= 0 ? siblings.value![idx.value + 1] ?? null : null));


// "ひと.つ" → gốc "ひと" + okurigana "つ"; "-" (tiền/hậu tố) bỏ khi đọc.
function readings(s: string | null) {
  return (s ?? "")
    .split(/[、,]\s*/)
    .filter(Boolean)
    .map((r) => {
      const [stem, oku] = r.split(".");
      return { stem, oku, spoken: r.replace(/[.\-]/g, "") };
    });
}

</script>

<template>
  <p v-if="isLoading" class="text-muted">Đang tải…</p>
  <p v-else-if="!data">
    Không tìm thấy kanji.
    <RouterLink to="/kanji" class="text-accent">← Quay lại</RouterLink>
  </p>
  <div v-else class="mx-auto max-w-5xl">
    <div class="flex items-center justify-between gap-3">
      <a href="#" class="inline-flex items-center gap-2 text-sm text-accent" @click.prevent="goBack">
        <LeftOutlined class="text-xs" /> {{ backLabel }}
      </a>
      <!-- replace: xem kanji trước/sau xong, nút quay lại vẫn về trang ban đầu -->
      <div class="flex gap-2">
        <RouterLink v-if="prev" :to="`/kanji/${prev.id}`" replace custom v-slot="{ navigate }">
          <a-button :aria-label="`Kanji trước: ${prev.literal}`" @click="navigate">
            <LeftOutlined class="text-xs" /><span class="jp ml-1">{{ prev.literal }}</span>
          </a-button>
        </RouterLink>
        <RouterLink v-if="next" :to="`/kanji/${next.id}`" replace custom v-slot="{ navigate }">
          <a-button :aria-label="`Kanji sau: ${next.literal}`" @click="navigate">
            <span class="jp mr-1">{{ next.literal }}</span><RightOutlined class="text-xs" />
          </a-button>
        </RouterLink>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-start gap-8">
      <StrokeOrder :key="data.id" :strokes="data.strokes" :literal="data.literal" />

      <div class="min-w-72 flex-1">
        <div class="flex items-center gap-3">
          <h2 class="m-0 text-2xl font-bold uppercase">{{ data.han_viet ?? data.literal }}</h2>
          <LevelTag :level="data.jlpt_level" />
          <BookmarkButton item-type="kanji" :item-id="data.id" />
        </div>
        <p class="mt-1 text-base text-muted">{{ data.meaning_vi || data.meaning_en }}</p>

        <dl class="mt-4 grid grid-cols-[5.5rem_1fr] items-center gap-x-4 gap-y-2">
          <template v-for="row in [
            { label: 'Âm On', list: readings(data.on_readings) },
            { label: 'Âm Kun', list: readings(data.kun_readings) },
          ]" :key="row.label">
            <template v-if="row.list.length">
              <dt class="text-sm text-muted">{{ row.label }}</dt>
              <dd class="flex flex-wrap gap-2">
                <span
                  v-for="r in row.list"
                  :key="r.stem + r.oku"
                  class="inline-flex items-center gap-1"
                >
                  <span class="jp text-base">{{ r.stem }}<span v-if="r.oku" class="text-muted">({{ r.oku }})</span></span>
                  <SpeakButton :text="r.spoken" />
                </span>
              </dd>
            </template>
          </template>
        </dl>

        <dl class="mt-4 grid grid-cols-[5.5rem_1fr] gap-x-4 gap-y-2 border-t border-line pt-4 text-sm">
          <template v-if="!data.strokes && data.stroke_count">
            <dt class="text-muted">Số nét</dt>
            <dd>{{ data.stroke_count }}</dd>
          </template>
          <template v-if="data.radical">
            <dt class="text-muted">Bộ thủ</dt>
            <dd>Bộ số {{ data.radical }}</dd>
          </template>
          <template v-if="gradeLabel(data.grade)">
            <dt class="text-muted">Cấp học</dt>
            <dd>{{ gradeLabel(data.grade) }}</dd>
          </template>
          <template v-if="data.meaning_vi && data.meaning_en">
            <dt class="text-muted">Tiếng Anh</dt>
            <dd>{{ data.meaning_en }}</dd>
          </template>
        </dl>
      </div>
    </div>

    <div v-if="data.words.length > 0" class="mt-10">
      <h3 class="mb-2 n-label">Từ chứa kanji này</h3>
      <ul class="divide-y divide-line">
        <li v-for="w in data.words" :key="w.id">
          <RouterLink
            :to="`/word/${w.id}`"
            class="flex items-baseline gap-3 py-1.5 hover:bg-accent-soft"
          >
            <span class="jp text-lg">{{ w.headword }}</span>
            <span class="text-sm text-muted">{{ w.reading_kana }}</span>
          </RouterLink>
        </li>
      </ul>
    </div>

    <NoteEditor item-type="kanji" :item-id="data.id" />
  </div>
</template>
