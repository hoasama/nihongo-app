<script setup lang="ts">
import { useSpeak } from "@nihongo/core/shared/useSpeak";
import Icon from "./Icon.vue";

defineProps<{ text: string; label?: string }>();
const { speak } = useSpeak();
</script>

<template>
  <button type="button" class="ico" :aria-label="label ?? `Nghe ${text}`" @click="speak(text)">
    <Icon name="speak" />
  </button>
</template>
