<script setup lang="ts">
// Khung chung của các trang chi tiết: nút quay lại, nút lưu, trạng thái lỗi / không tìm thấy, ghi chú.
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import type { ItemType } from "@nihongo/core/shared/types";
import BookmarkButton from "./BookmarkButton.vue";
import NoteEditor from "./NoteEditor.vue";
import { NOUN } from "./constants";
import { useTab } from "./useTab";

defineProps<{ type: ItemType; id: number; found: boolean; loading: boolean; failed: boolean }>();
const { base, backLabel } = useTab();
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button :default-href="base" :text="backLabel" /></ion-buttons>
        <!-- Trang từ đặt nút lưu ngay cạnh từ -->
        <div v-if="type !== 'word'" slot="end" class="actions">
          <BookmarkButton :type="type" :id="id" />
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div v-if="found" class="body">
        <slot />
        <NoteEditor :type="type" :id="id" />
      </div>
      <p v-else-if="failed" class="empty">Không đọc được dữ liệu. Hãy đóng app rồi mở lại.</p>
      <p v-else-if="!loading" class="empty">Không tìm thấy {{ NOUN[type] }}.</p>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.actions { padding-right: 8px; }
.body { padding-top: 8px; }
</style>
