<script setup lang="ts" generic="T extends string">
defineProps<{ options: { value: T; label: string; mark?: string }[]; label: string }>();
const model = defineModel<T>({ required: true });
</script>

<template>
  <div class="seg" role="group" :aria-label="label">
    <button v-for="o in options" :key="o.value" type="button" :aria-pressed="model === o.value" @click="model = o.value">
      {{ o.label }}<span v-if="o.mark" class="mark" role="img" :aria-label="o.mark" />
    </button>
  </div>
</template>

<style scoped>
.seg { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); padding: 3px; border-radius: 10px; background: var(--panel); }
button { position: relative; min-height: 38px; border-radius: 8px; font-size: 14px; color: var(--text2); }
button[aria-pressed="true"] { background: var(--line2); color: var(--text); font-weight: 600; }
.mark { position: absolute; top: 6px; right: 6px; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
</style>
