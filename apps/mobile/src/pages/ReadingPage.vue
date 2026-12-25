<script setup lang="ts">
import { ref } from "vue";
import { useRoute } from "vue-router";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar, alertController, onIonViewWillLeave, useIonRouter } from "@ionic/vue";
import { READINGS } from "@nihongo/core/reading/readings";
import { furiganaToPlain } from "@nihongo/core/shared/furigana";
import { useSpeak } from "@nihongo/core/shared/useSpeak";
import { generated, removeGenerated } from "../shared/generated";
import FuriganaText from "../shared/FuriganaText.vue";

const { id } = useRoute().params;
const reading = [...generated.value, ...READINGS].find((r) => r.id === id);
const showVi = ref(true);
const { speak } = useSpeak();

const sayAll = (rate?: number) => speak(reading!.sentences.map((s) => furiganaToPlain(s.jp)).join(" "), { rate });
const stop = () => window.speechSynthesis?.cancel();
onIonViewWillLeave(stop);

const router = useIonRouter();
async function askDelete() {
  const alert = await alertController.create({
    header: "Xoá hẳn bài này?",
    buttons: [
      { text: "Huỷ", role: "cancel" },
      { text: "Xoá", role: "destructive", handler: () => {
        removeGenerated(reading!.id);
        router.navigate("/learn/reading", "back", "replace");
      } },
    ],
  });
  await alert.present();
}
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/learn/reading" text="Luyện đọc" /></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <template v-if="reading">
        <div class="title">
          <h1 lang="ja">{{ furiganaToPlain(reading.titleJp) }}</h1>
          <span class="tag level">{{ reading.level }}</span>
        </div>
        <div class="sub">{{ reading.titleVi }}</div>

        <div class="actions">
          <button type="button" class="play" @click="sayAll()">Đọc cả bài</button>
          <button type="button" class="press" @click="sayAll(0.6)">Đọc chậm</button>
          <button type="button" class="press" @click="stop">Dừng</button>
        </div>

        <div class="bar">
          <span class="muted">Chạm vào câu để nghe.</span>
          <button type="button" class="more" @click="showVi = !showVi">{{ showVi ? "Ẩn bản dịch" : "Hiện bản dịch" }}</button>
        </div>
        <div class="card list">
          <button v-for="(s, i) in reading.sentences" :key="i" type="button" class="press sentence" @click="speak(furiganaToPlain(s.jp))">
            <FuriganaText :text="s.jp" />
            <span v-if="showVi" class="vi">{{ s.vi }}</span>
          </button>
        </div>
        <button v-if="reading.id.startsWith('gen-')" type="button" class="delete" @click="askDelete">Xoá bài này</button>
      </template>
      <p v-else class="empty">Không tìm thấy bài đọc.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
ion-content { --padding-top: 8px; }
.title { display: flex; align-items: center; gap: 10px; }
h1 { margin: 0; font-size: 28px; line-height: 1.25; font-weight: 700; }
.sub { font-size: 17px; color: var(--text2); }
.actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
.actions button { min-height: 48px; border-radius: 12px; font-size: 15px; font-weight: 600; }
.actions .play { background: var(--btn); color: var(--on-btn); }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 8px 0; font-size: 15px; }
.sentence { display: block; width: 100%; padding: 8px 16px 12px; text-align: left; }
.delete { min-height: 44px; margin-top: 16px; color: var(--danger); font-weight: 500; }
.vi { display: block; font-size: 15px; color: var(--text2); }
</style>
