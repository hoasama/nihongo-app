<script setup lang="ts">
defineProps<{ label: string; hint?: string; on: boolean }>();
defineEmits<{ toggle: [on: boolean] }>();
</script>

<template>
  <button type="button" role="switch" class="press switch-row" :aria-checked="on" @click="$emit('toggle', !on)">
    <span class="text">{{ label }}<small v-if="hint" class="muted">{{ hint }}</small></span>
    <span class="track" />
  </button>
</template>

<style scoped>
.switch-row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 16px; text-align: left; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
small { font-size: 13px; line-height: 1.4; }
.track { flex: none; position: relative; width: 51px; height: 31px; border-radius: 16px; background: var(--line2); transition: background-color 0.15s; }
.track::after { content: ""; position: absolute; top: 2px; left: 2px; width: 27px; height: 27px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / 25%); transition: transform 0.15s; }
[aria-checked="true"] .track { background: var(--btn); }
[aria-checked="true"] .track::after { transform: translateX(20px); }
@media (prefers-reduced-motion: reduce) { .track, .track::after { transition: none; } }
</style>
