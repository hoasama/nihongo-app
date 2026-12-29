<script lang="ts">
// Icon nét của bản thiết kế: [cạnh khung vẽ, độ dày nét, nét vẽ]
const ICONS = {
  dictionary: [24, 1.8, "M11 3a8 8 0 100 16 8 8 0 100-16zM21 21l-4.3-4.3"],
  kanji: [24, 1.8, "M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"],
  review: [24, 1.8, "M12 5a3 3 0 10-5.997.125 4 4 0 00-2.526 5.77 4 4 0 00.556 6.588A4 4 0 1012 18zM12 5a3 3 0 115.997.125 4 4 0 012.526 5.77 4 4 0 01-.556 6.588A4 4 0 1112 18zM15 13a4.5 4.5 0 01-3-4 4.5 4.5 0 01-3 4M17.599 6.5a3 3 0 00.399-1.375M6.003 5.125A3 3 0 006.401 6.5M3.477 10.896a4 4 0 01.585-.396M19.938 10.5a4 4 0 01.585.396M6 18a4 4 0 01-1.967-.516M19.967 17.484A4 4 0 0118 18"],
  learn: [24, 1.8, "M12 6.500C10 5 7 4.500 3 4.500V18.500c4 0 7 .5 9 2 2-1.500 5-2 9-2V4.500c-4 0-7 .5-9 2zM12 6.500v14"],
  saved: [24, 1.8, "M19 21l-7-4-7 4V5a2 2 0 012-2h10a2 2 0 012 2v16z"],
  info: [24, 1.7, "M12 3a9 9 0 100 18 9 9 0 100-18zM12 11v6M12 7.5v.1"],
  eye: [24, 1.7, "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 100-6z"],
  eyeOff: [24, 1.7, "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 100-6zM4 4l16 16"],
  done: [24, 1.5, "M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 100-19zM7.5 12.5l3 3 6-6.5"],
  search: [18, 1.7, "M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 100-11zM12.2 12.2L16 16"],
  speak: [20, 1.6, "M3 7.5v5h3l4 3.5V4L6 7.5zM13 7.5a3.5 3.5 0 010 5M15.2 5a7 7 0 010 10"],
  bookmark: [20, 1.6, "M5 3h10v14l-5-3.8L5 17z"],
  flame: [24, 1.8, "M12 3c1 3.5 6 6 6 11a6 6 0 01-12 0c0-2 1-3.500 2-4.500 .5 1.500 1 2 2 2.500 0-3.500 .5-6.500 2-9z"],
  chart: [24, 1.8, "M3 20h18M6 20v-7M10 20V5M14 20V9M18 20v-6"],
  check: [18, 2, "M3.5 9.5l3.500 3.500 7.500-8"],
  close: [20, 2, "M5 5l10 10M15 5L5 15"],
  prev: [18, 2, "M11 3L5 9l6 6"],
  next: [18, 2, "M7 3l6 6-6 6"],
} as const;
export type IconName = keyof typeof ICONS;
</script>

<script setup lang="ts">
withDefaults(defineProps<{ name: IconName; size?: number; filled?: boolean }>(), { size: 22 });
</script>

<template>
  <svg
    aria-hidden="true"
    :width="size"
    :height="size"
    :viewBox="`0 0 ${ICONS[name][0]} ${ICONS[name][0]}`"
    :fill="filled ? 'currentColor' : 'none'"
    stroke="currentColor"
    :stroke-width="ICONS[name][1]"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path :d="ICONS[name][2]" />
  </svg>
</template>
