<script setup lang="ts">
import { watch } from "vue";
import { useQuery } from "@tanstack/vue-query";
import { IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabButton, IonTabs, useIonRouter } from "@ionic/vue";
import { useRoute } from "vue-router";
import { getDeckCounts } from "@nihongo/core/db/srs.repo";
import { getDb } from "../db/client";
import Icon, { type IconName } from "../shared/Icon.vue";

const TABS: { tab: IconName | "learn"; label: string }[] = [
  { tab: "dictionary", label: "Tra từ" },
  { tab: "kanji", label: "Kanji" },
  { tab: "learn", label: "Học" },
  { tab: "review", label: "Ôn" },
  { tab: "saved", label: "Đã lưu" },
];
const route = useRoute();
const router = useIonRouter();

// Số thẻ cần ôn trên tab Ôn. Đếm lại mỗi lần đổi màn: ôn xong hoặc đánh dấu ngữ pháp đã học thì số đổi.
const { data: due, refetch } = useQuery({
  queryKey: ["srs-due"],
  refetchOnWindowFocus: true,
  queryFn: async () => (await getDeckCounts(getDb(), null, 0)).due,
});
watch(() => route.path, () => void refetch());

// Bấm vào tab đang mở thì về trang gốc của tab. Không để Ionic tự làm: nó lùi về một vị trí ghi nhớ trong lịch sử,
// vị trí đó có thể đã thuộc tab khác (sau khi quay lại rồi đi hướng khác) nên mở nhầm màn.
function toTabRoot(e: Event) {
  const tab = (e.target as Element).closest<HTMLIonTabButtonElement>("ion-tab-button")?.tab;
  if (!route.path.startsWith(`/${tab}/`)) return;
  e.preventDefault();
  e.stopPropagation();
  router.navigate(`/${tab}`, "back", "push");
}
</script>

<template>
  <ion-page>
    <ion-tabs :class="{ studying: route.path.includes('/session/') }">
      <ion-router-outlet />
      <ion-tab-bar slot="bottom" @click.capture="toTabRoot">
        <ion-tab-button v-for="t in TABS" :key="t.tab" :tab="t.tab" :href="`/${t.tab}`" :class="{ raised: t.tab === 'learn' }">
          <template v-if="t.tab === 'learn'">
            <span class="float">
              <!-- Cùng hình với icon app (public/icon.svg) -->
              <svg aria-hidden="true" width="40" height="40" viewBox="70 70 372 372">
                <g v-for="i in 5" :key="i" :transform="`rotate(${i * 72} 256 256)`">
                  <path class="petal" d="M256 256C189.600 233.900 163.800 145.400 206.200 84.600L256 108.500L305.800 84.600C348.200 145.400 322.400 233.900 256 256Z" />
                  <path class="vein" d="M256 256V154.600" />
                </g>
                <circle class="core" cx="256" cy="256" r="28" />
              </svg>
            </span>
            <ion-label class="sr">{{ t.label }}</ion-label>
          </template>
          <template v-else>
            <span class="pill" :class="t.tab"><Icon :name="t.tab" :size="24" /><span v-if="t.tab === 'review' && due" aria-hidden="true" class="badge">{{ due > 99 ? "99+" : due }}</span></span>
            <ion-label>{{ t.label }}<span v-if="t.tab === 'review' && due" class="sr">, {{ due }} thẻ cần ôn</span></ion-label>
          </template>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  </ion-page>
</template>

<style scoped>
.studying ion-tab-bar { display: none; }
/* Đang gõ chữ trên máy cảm ứng: bàn phím đẩy thanh tab lên, che mất chỗ. Ionic chỉ tự ẩn trong app native.
   shortcut: dựa vào focus, Android đóng bàn phím bằng nút Back thì thanh tab còn ẩn tới khi chạm ra ngoài; cần đúng hơn thì dùng visualViewport. */
@media (pointer: coarse) {
  ion-tabs:has(input:focus, textarea:focus) ion-tab-bar { display: none; }
}
.badge { position: absolute; top: -4px; left: 34px; min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--btn); color: var(--on-btn); font-size: 11px; line-height: 18px; font-weight: 600; text-align: center; }
.pill { position: relative; width: 56px; height: 28px; border-radius: 14px; display: grid; place-items: center; }
ion-tab-button { font-size: 11px; --padding-start: 0; --padding-end: 0; }
ion-label { margin: 2px 0 0; font-size: 11px; font-weight: 500; }
.tab-selected .pill { background: var(--acc-bg); color: var(--acc-fg); }
.tab-selected ion-label { font-weight: 600; }
.tab-selected svg { stroke-width: 2.2; }
.tab-selected .saved svg { fill: currentColor; }

/* Nút Học nổi lên trên thanh tab: Ionic mặc định cắt phần tràn ra ngoài */
ion-tab-bar { contain: none; }
ion-tab-button::part(native) { overflow: visible; }
.float {
  position: absolute; top: -24px; left: 50%; width: 62px; height: 62px; margin-left: -31px;
  display: grid; place-items: center; border: 4px solid var(--panel); border-radius: 22px;
  background: var(--btn); box-shadow: 0 6px 20px color-mix(in srgb, var(--btn) 55%, transparent);
}
/* Hiệu ứng chạm và focus của Ionic vẽ theo ô tab, lệch với nút nổi: tắt đi, làm ngay trên nút */
.raised { --ripple-color: transparent; --background-focused: transparent; }
.float { transition: transform 0.12s; }
.raised:active .float { transform: scale(0.93); }
.tab-selected .float { outline: 2px solid var(--accent); }
.raised.ion-focused .float { outline: 3px solid var(--text); }
.petal { fill: #ffffff; }
.vein { stroke: var(--btn); stroke-width: 8; stroke-linecap: round; }
.core { fill: #353a4f; }
</style>
