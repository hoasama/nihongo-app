<script setup lang="ts">
import { IonIcon, IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs } from "@ionic/vue";
import { searchOutline, starOutline } from "ionicons/icons";
</script>

<template>
  <ion-page>
    <ion-tabs>
      <ion-router-outlet />
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="dictionary" href="/dictionary">
          <ion-icon :icon="searchOutline" aria-hidden="true" />
          <ion-label>Tra từ</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="saved" href="/saved">
          <ion-icon :icon="starOutline" aria-hidden="true" />
          <ion-label>Đã lưu</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  </ion-page>
</template>
