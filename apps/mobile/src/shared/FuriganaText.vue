<script setup lang="ts">
import { parseFurigana } from "@nihongo/core/shared/furigana";

defineProps<{ text: string }>();
</script>

<template>
  <span
    ><template v-for="(s, i) in parseFurigana(text)" :key="i"
      ><ruby v-if="s.rt">{{ s.base }}<rt>{{ s.rt }}</rt></ruby
      ><template v-else>{{ s.base }}</template></template
    ></span
  >
</template>
