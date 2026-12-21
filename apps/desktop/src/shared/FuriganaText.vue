<script setup lang="ts">
// Render ký hiệu furigana của OpenJLPT: "{漢字|かな}" → ruby, phần ngoài ngoặc giữ nguyên.
// Ví dụ: "もう{会|あ}った" → もう<ruby>会<rt>あ</rt></ruby>った
// Ẩn/hiện theo cài đặt "Hiện furigana" (Settings) — khi tắt, hiện chữ Hán trơn, bỏ cách đọc nhỏ.
import { parseFurigana } from "@nihongo/core/shared/furigana";
import { useSettings } from "./settingsStore";

const props = defineProps<{ text: string }>();
const settings = useSettings();
</script>

<template>
  <span
    ><template v-for="(seg, i) in parseFurigana(props.text)" :key="i"
      ><ruby v-if="seg.rt && settings.showFurigana"
        >{{ seg.base }}<rt class="text-[0.5em] text-accent">{{
          seg.rt
        }}</rt></ruby
      ><template v-else>{{ seg.base }}</template></template
    ></span
  >
</template>
