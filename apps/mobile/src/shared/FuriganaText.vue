<script setup lang="ts">
import { computed } from "vue";
import { blankSegs, highlightSegs, parseFurigana } from "@nihongo/core/shared/furigana";

/** blank: che phần `highlight` thành chỗ trống thay vì tô màu. */
const props = defineProps<{ text: string; highlight?: string[]; blank?: boolean }>();
const segs = computed(() => {
  const s = highlightSegs(parseFurigana(props.text), props.highlight ?? []);
  return props.blank ? blankSegs(s) : s;
});
</script>

<template>
  <span lang="ja"
    ><template v-for="(s, i) in segs" :key="i"
      ><ruby v-if="s.rt" :class="{ hl: s.hl }">{{ s.base }}<rt>{{ s.rt }}</rt></ruby
      ><span v-else :class="{ hl: s.hl }">{{ s.base }}</span></template
    ></span
  >
</template>

<style scoped>
span { font-size: calc(18px * var(--jp, 1)); line-height: 2; }
rt { font-size: 10px; font-weight: 400; color: var(--muted); }
</style>
