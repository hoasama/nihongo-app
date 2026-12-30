<script lang="ts">
export const PETAL = "M0 -1.4C-3.3 -3.4 -3.7 -8 -1.7 -10.6L0 -9.1L1.7 -10.6C3.7 -8 3.3 -3.4 0 -1.4Z";
</script>

<script setup lang="ts">
// Hoa sakura. Nhụy cùng màu nền phía sau: nền không phải --panel thì đặt --core.
defineProps<{ size: number }>();
</script>

<template>
  <svg aria-hidden="true" class="flower" :width="size" :height="size" viewBox="-12 -12 24 24">
    <path v-for="i in 5" :key="i" :d="PETAL" :transform="`rotate(${i * 72})`" />
    <circle r="2.1" />
  </svg>
</template>

<style scoped>
.flower { fill: var(--accent); }
circle { fill: var(--core, var(--panel)); }
</style>
