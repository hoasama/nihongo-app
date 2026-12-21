<script setup lang="ts">
// Danh sách nghĩa của một từ: chỉ hiện nghĩa đầu (nghĩa chính), các nghĩa còn lại bấm mới hiện.
import { computed, ref, watch } from "vue";
import type { Sense } from "@nihongo/core/shared/types";
import { formatPos } from "@nihongo/core/shared/pos";

const props = defineProps<{ senses: Sense[]; showPos?: boolean }>();
const expanded = ref(false);
watch(() => props.senses, () => (expanded.value = false)); // sang từ khác thì thu gọn lại
const shown = computed(() => (expanded.value ? props.senses : props.senses.slice(0, 1)));
</script>

<template>
  <div class="mt-4">
    <ol class="mb-0 list-decimal space-y-1 pl-5 text-lg">
      <li v-for="(s, i) in shown" :key="i">
        <span v-if="showPos && formatPos(s.part_of_speech)" class="mr-2 text-xs text-muted">{{
          formatPos(s.part_of_speech)
        }}</span>
        <span>{{ s.gloss_vi || s.gloss_en }}</span>
        <span v-if="s.gloss_vi && s.gloss_en" class="ml-2 text-base text-muted">({{ s.gloss_en }})</span>
      </li>
    </ol>
    <button
      v-if="senses.length > 1"
      type="button"
      class="mt-2 cursor-pointer text-sm text-accent hover:underline"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? "Thu gọn" : `Xem thêm ${senses.length - 1} nghĩa` }}
    </button>
  </div>
</template>
