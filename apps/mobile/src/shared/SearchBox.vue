<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import Icon from "./Icon.vue";

defineProps<{ label: string; placeholder: string }>();
const query = defineModel<string>({ required: true });
let timer: ReturnType<typeof setTimeout> | undefined;
function onInput(e: Event) {
  const { value } = e.target as HTMLInputElement;
  clearTimeout(timer);
  timer = setTimeout(() => (query.value = value), 250);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <label class="search">
    <Icon name="search" :size="18" class="muted" />
    <input
      type="search"
      :value="query"
      :aria-label="label"
      :placeholder="placeholder"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="search"
      @input="onInput"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
    />
  </label>
</template>

<style scoped>
.search { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 14px; border-radius: 12px; background: var(--panel); }
.search:focus-within { outline: 2px solid var(--accent); }
/* 16px trở lên thì iPhone không tự phóng to trang khi gõ */
input { flex: 1; min-width: 0; height: 40px; border: 0; padding: 0; outline: 0; background: transparent; color: var(--text); font: inherit; font-size: 16px; }
input::placeholder { color: var(--muted); opacity: 1; }
</style>
