<script setup lang="ts">
// Bông hoa mừng ôn xong: chạm vào thì cánh hoa rơi một lượt khắp màn; `fall` thì rơi ngay khi hiện.
import { ref } from "vue";
import Flower, { PETAL } from "./Flower.vue";

const props = defineProps<{ size: number; fall?: boolean }>();
const still = matchMedia("(prefers-reduced-motion: reduce)").matches; // máy tắt chuyển động: chỉ còn bông hoa
const run = ref(props.fall ? 1 : 0);
// [vị trí ngang %, lệch ngang px, góc xoay, trễ s, thời gian rơi s]
const PETALS = [[8, 26, 260, 0, 2.3], [22, -18, -220, 0.25, 2.6], [37, 30, 300, 0.1, 2.2], [52, -24, -280, 0.4, 2.7], [66, 20, 240, 0.15, 2.4], [80, -30, -260, 0.5, 2.5], [92, 14, 200, 0.3, 2.2]];
// Rơi hết hoặc rời màn thì gỡ cánh hoa: Ionic ẩn rồi hiện lại màn cũ, cánh hoa còn đó sẽ tự rơi lại.
function clear(e: Event) {
  const el = e.currentTarget as HTMLElement;
  if (el.isConnected && !el.getAnimations({ subtree: true }).length) run.value = 0; // không còn trong trang: lượt cũ, đã có lượt mới thay
}
</script>

<template>
  <component
    :is="still ? 'span' : 'button'" class="bloom" :type="still ? undefined : 'button'" :aria-label="still ? undefined : 'Xem hoa rơi'"
    :style="{ width: `${size}px`, height: `${size}px` }" @click="run++"
  ><Flower :size="size * 0.625" /></component>
  <div v-if="run && !still" :key="run" class="petals" aria-hidden="true" @animationend="clear" @animationcancel="clear">
    <svg
      v-for="[x, dx, r, delay, time] in PETALS" :key="x" width="14" height="14" viewBox="-6 -11 12 12"
      :style="{ left: `${x}%`, '--dx': `${dx}px`, '--r': `${r}deg`, animationDelay: `${delay}s`, animationDuration: `${time}s` }"
    ><path :d="PETAL" /></svg>
  </div>
</template>

<style scoped>
.bloom { --core: var(--acc-bg); flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--acc-bg); }
.petals { position: fixed; inset: 0; z-index: 1; overflow: hidden; pointer-events: none; } /* fixed: phủ cả ion-page, không cuộn theo nội dung */
.petals svg { position: absolute; top: -20px; fill: var(--accent); opacity: 0; animation: fall cubic-bezier(0.3, 0.1, 0.6, 1); }
@keyframes fall {
  12% { opacity: 0.95; }
  100% { opacity: 0; transform: translate(var(--dx), 90vh) rotate(var(--r)); }
}
</style>
