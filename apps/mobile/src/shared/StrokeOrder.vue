<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "./Icon.vue";

const props = defineProps<{ strokes: string[] | null; literal: string }>();
const total = computed(() => props.strokes?.length ?? 0);
const step = ref(total.value); // số nét đang hiện
const drawing = ref<"all" | number | null>("all"); // nét đang chạy hiệu ứng: tất cả, một nét, hoặc không
const run = ref(0); // đổi key → vẽ lại SVG → hiệu ứng chạy lại từ đầu

function replay() {
  step.value = total.value;
  drawing.value = "all";
  run.value++;
}
function back() {
  drawing.value = null;
  step.value = Math.max(0, step.value - 1);
}
function forward() {
  if (step.value === total.value) return;
  drawing.value = step.value++;
}
</script>

<template>
  <div class="strokes">
    <component
      :is="strokes ? 'button' : 'div'"
      class="box"
      :type="strokes ? 'button' : undefined"
      :aria-label="strokes ? `Xem viết lại chữ ${literal}` : undefined"
      @click="replay"
    >
      <svg :key="run" viewBox="0 0 109 109" :aria-hidden="!!strokes" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M54.5 0v109M0 54.5h109" class="ghost" stroke-width="0.5" stroke-dasharray="2 2" />
        <template v-if="strokes">
          <path v-for="(d, i) in strokes" :key="`g${i}`" :d="d" class="ghost" stroke-width="5" />
          <path
            v-for="(d, i) in strokes.slice(0, step)"
            :key="i"
            :d="d"
            pathLength="1"
            :class="[i === step - 1 && step < total ? 'last' : 'ink', { draw: drawing === 'all' || drawing === i }]"
            :style="drawing === 'all' ? { animationDelay: `${0.3 + i * 0.6}s` } : undefined"
            stroke-width="5"
          />
        </template>
        <text v-else x="54.5" y="86" text-anchor="middle" font-size="86" lang="ja">{{ literal }}</text>
      </svg>
    </component>
    <div v-if="strokes" class="steps">
      <button type="button" class="ico" aria-label="Lùi một nét" @click="back"><Icon name="prev" /></button>
      <span aria-live="polite">Nét {{ step }}/{{ total }}</span>
      <button type="button" class="ico" aria-label="Thêm một nét" @click="forward"><Icon name="next" /></button>
    </div>
  </div>
</template>

<style scoped>
.strokes { width: 240px; margin: 0 auto; }
.box { display: block; width: 240px; height: 240px; background: var(--well); border: 1px solid var(--line2); border-radius: 4px; }
.box svg { display: block; width: 100%; height: 100%; }
.ghost { stroke: var(--line); }
.ink { stroke: var(--text); }
.last { stroke: var(--accent); }
.draw { stroke-dasharray: 1; animation: draw 0.5s ease-in-out both; }
@keyframes draw {
  from { stroke-dashoffset: 1; opacity: 0; } /* opacity: đầu nét tròn vẫn để lại một chấm khi chưa vẽ */
  1% { opacity: 1; }
  to { stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .draw { animation: none; }
}
text { fill: var(--text); }
.steps { display: flex; align-items: center; justify-content: space-between; margin-top: 4px; font-variant-numeric: tabular-nums; }
</style>
