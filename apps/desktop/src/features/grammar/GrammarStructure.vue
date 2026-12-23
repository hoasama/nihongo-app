<script setup lang="ts">
// Cấu trúc một mẫu ngữ pháp: chỗ điền nằm trong ô viền đứt, phần cố định tô màu nhấn.
import { computed } from "vue";
import { parseStructure } from "@nihongo/core/grammar/pattern";

const props = defineProps<{ structure: string }>();
const tokens = computed(() => parseStructure(props.structure));
</script>

<template>
  <p class="flex flex-wrap items-center gap-x-2 gap-y-2">
    <template v-for="(t, i) in tokens" :key="i">
      <span v-if="t.kind === 'slot'" class="rounded-lg border border-dashed border-muted px-2.5 py-0.5">{{ t.text }}</span>
      <span v-else-if="t.kind === 'jp'" class="jp text-xl font-bold text-accent">{{ t.text }}</span>
      <span v-else class="text-sm text-muted">{{ t.text }}</span>
    </template>
  </p>
</template>
