<script setup lang="ts">
import { IonButton, IonIcon } from "@ionic/vue";
import { volumeHighOutline } from "ionicons/icons";
import { useSpeak } from "@nihongo/core/shared/useSpeak";

defineProps<{ text: string }>();
const { speak } = useSpeak();
</script>

<template>
  <ion-button fill="clear" aria-label="Phát âm" @click="speak(text)">
    <ion-icon slot="icon-only" :icon="volumeHighOutline" aria-hidden="true" />
  </ion-button>
</template>
