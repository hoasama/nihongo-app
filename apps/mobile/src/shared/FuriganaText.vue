<script setup lang="ts">
import { computed } from "vue";
import { highlightSegs, parseFurigana } from "@nihongo/core/shared/furigana";

const props = defineProps<{ text: string; highlight?: string[] }>();
const segs = computed(() => highlightSegs(parseFurigana(props.text), props.highlight ?? []));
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
span { font-size: 18px; line-height: 2; }
rt { font-size: 10px; font-weight: 400; color: var(--muted); }
</style>
