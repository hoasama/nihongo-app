<script setup lang="ts">
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from "@ionic/vue";
import { useTab } from "../shared/useTab";

const { base, backLabel } = useTab();
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button :default-href="base === '/review' ? '/review/settings' : base" :text="backLabel" /></ion-buttons>
        <ion-title>Nguồn dữ liệu</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <ul>
        <li><strong>JMdict</strong>, <strong>KANJIDIC2</strong> — © Electronic Dictionary Research and Development Group (EDRDG), giấy phép CC BY-SA 4.0.</li>
        <li><strong>KanjiVG</strong> — © Ulrich Apel, kanjivg.tagaini.net, giấy phép CC BY-SA 3.0.</li>
        <li><strong>OpenJLPT</strong> (evanclan/OpenJLPT) — từ vựng, kanji theo cấp JLPT, câu ví dụ, ngữ pháp (bản dịch tiếng Việt có chỉnh sửa), giấy phép CC BY-SA 4.0.</li>
        <li><strong>Tatoeba</strong> — câu ví dụ gốc, qua OpenJLPT, giấy phép CC BY 2.0 FR.</li>
      </ul>
    </ion-content>
  </ion-page>
</template>
