<script setup lang="ts">
// Render ký hiệu furigana của OpenJLPT: "{漢字|かな}" → ruby, phần ngoài ngoặc giữ nguyên.
// Ví dụ: "もう{会|あ}った" → もう<ruby>会<rt>あ</rt></ruby>った
// Ẩn/hiện theo cài đặt "Hiện furigana" (Settings) — khi tắt, hiện chữ Hán trơn, bỏ cách đọc nhỏ.
// highlight: các đoạn tô màu nhấn (phần của mẫu ngữ pháp trong câu ví dụ).
import { computed } from "vue";
import { highlightSegs, parseFurigana } from "@nihongo/core/shared/furigana";
import { useSettings } from "./settingsStore";

const props = defineProps<{ text: string; highlight?: string[] }>();
const settings = useSettings();
const segs = computed(() => {
  const s = parseFurigana(props.text);
  return props.highlight ? highlightSegs(s, props.highlight) : s;
});
const HL = "font-bold text-accent";
</script>

<template>
  <span
    ><template v-for="(seg, i) in segs" :key="i"
      ><ruby v-if="seg.rt && settings.showFurigana" :class="seg.hl && HL"
        >{{ seg.base }}<rt class="text-[0.5em] font-normal text-muted">{{
          seg.rt
        }}</rt></ruby
      ><span v-else-if="seg.hl" :class="HL">{{ seg.base }}</span
      ><template v-else>{{ seg.base }}</template></template
    ></span
  >
</template>
