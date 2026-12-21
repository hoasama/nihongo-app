<script setup lang="ts">
import { useSpeak } from "@nihongo/core/shared/useSpeak";
import { useSettings } from "../settingsStore";

const props = defineProps<{ text: string }>();
const { speak, supported } = useSpeak();
const settings = useSettings();

function onClick() {
  speak(props.text, {
    rate: settings.ttsRate,
    voiceURI: settings.ttsVoiceURI || undefined,
  });
}
</script>

<template>
  <a-button
    type="text"
    class="shrink-0"
    :title="
      supported
        ? 'Phát âm'
        : 'Máy chưa có giọng tiếng Nhật — cài gói giọng ja-JP trong Windows (Settings → Time & language → Speech)'
    "
    aria-label="Phát âm"
    @click="onClick"
  >
    <template #icon>
      <!-- SoundOutlined của antd trông như cái loa phóng thanh -->
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        class="size-5"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M11 5 6 9H3v6h3l5 4z" />
        <path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" />
      </svg>
    </template>
  </a-button>
</template>
