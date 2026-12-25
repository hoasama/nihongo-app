<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonToolbar } from "@ionic/vue";
import { ADJ_FORMS, VERB_FORMS, type ConjKind } from "@nihongo/core/conjugation/conjugate";
import Icon from "../shared/Icon.vue";
import SegmentPicker from "../shared/SegmentPicker.vue";

const KINDS: { value: ConjKind; label: string }[] = [
  { value: "verb", label: "Động từ" },
  { value: "adj", label: "Tính từ い / な" },
];
const kind = ref<ConjKind>("verb");
const groups = computed(() => {
  const forms = (kind.value === "verb" ? VERB_FORMS : ADJ_FORMS).map(([id, name, level]) => ({ id, name, level }));
  return ["N5", "N4", "N3"].map((level) => ({ level, items: forms.filter((f) => f.level === level) })).filter((g) => g.items.length);
});
</script>

<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button default-href="/learn" text="Học" /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <div class="head">
          <div class="head-row"><h1>Chia thể</h1></div>
          <SegmentPicker v-model="kind" class="kinds" label="Loại từ" :options="KINDS" />
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <RouterLink :to="`/learn/conjugation/${kind}/mix`" class="card press item">
        <span class="name mix">Luyện tổng hợp</span>
        <Icon name="next" :size="16" class="muted" />
      </RouterLink>
      <template v-for="g in groups" :key="g.level">
        <h2 class="h2">Thể {{ g.level }}</h2>
        <div class="card list">
          <RouterLink v-for="f in g.items" :key="f.id" :to="`/learn/conjugation/${kind}/${f.id}`" class="press item">
            <span class="name">{{ f.name }}</span>
            <Icon name="next" :size="16" class="muted" />
          </RouterLink>
        </div>
      </template>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.kinds { margin-bottom: 16px; }
.item { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 16px; }
.name { flex: 1; min-width: 0; font-size: 17px; }
.mix { font-weight: 600; color: var(--accent); }
</style>
