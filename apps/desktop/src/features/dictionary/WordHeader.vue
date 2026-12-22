<script setup lang="ts">
// Đầu trang chi tiết từ: từ, cách đọc, badge từ loại + cấp độ, nút phát âm và lưu.
import type { getWordDetail } from "@nihongo/core/db/words.repo";
import { primaryPos } from "@nihongo/core/shared/pos";
import SpeakButton from "../../shared/tts/SpeakButton.vue";
import BookmarkButton from "../../shared/BookmarkButton.vue";
import LevelTag from "../../shared/LevelTag.vue";

defineProps<{ word: NonNullable<Awaited<ReturnType<typeof getWordDetail>>> }>();
</script>

<template>
  <div>
    <div class="flex items-center gap-4">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        <h2 class="jp n-title">{{ word.headword }}</h2>
        <div class="flex flex-wrap items-center gap-2">
          <a-tag v-if="primaryPos(word.senses[0]?.part_of_speech)" class="me-0!" :bordered="false">{{
            primaryPos(word.senses[0]?.part_of_speech)
          }}</a-tag>
          <LevelTag :level="word.jlpt_level" class="me-0!" />
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <!-- Đọc theo kana: 辛い có hai cách đọc からい / つらい -->
        <SpeakButton :text="word.reading_kana" />
        <BookmarkButton item-type="word" :item-id="word.id" />
      </div>
    </div>
    <p class="jp n-subtitle text-accent">{{ word.reading_kana }}</p>
  </div>
</template>
