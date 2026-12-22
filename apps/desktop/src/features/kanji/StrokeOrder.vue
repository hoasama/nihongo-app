<script setup lang="ts">
import { ref, computed } from "vue";
import { LeftOutlined, RightOutlined } from "@antdv-next/icons";

const props = defineProps<{ strokes: string[] | null; literal: string }>();

const total = computed(() => props.strokes?.length ?? 0);
// step = số nét đang hiện; replay = vẽ lần lượt mọi nét, còn bấm ‹ › thì chỉ nét cuối chạy hiệu ứng.
const step = ref(total.value);
const replay = ref(true);
// Đổi key → Vue render lại SVG → animation CSS chạy lại từ đầu.
const run = ref(0);

function play() {
  step.value = total.value;
  replay.value = true;
  run.value++;
}
function go(d: number) {
  step.value = Math.min(total.value, Math.max(1, step.value + d));
  replay.value = false;
  run.value++;
}
</script>

<template>
  <div class="flex w-52 flex-col gap-3">
    <div class="relative aspect-square w-full border border-line">
      <span class="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
      <span class="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-line" />
      <svg
        v-if="strokes"
        :key="run"
        viewBox="0 0 109 109"
        class="stroke-order relative h-full w-full cursor-pointer"
        role="img"
        :aria-label="`Thứ tự nét chữ ${literal}, ${total} nét`"
        @click="play"
      >
        <path v-for="(d, i) in strokes" :key="`g${i}`" :d="d" class="guide" />
        <template v-for="(d, i) in strokes" :key="i">
          <path
            v-if="i < step"
            :d="d"
            pathLength="1"
            :class="replay || i === step - 1 ? 'ink' : 'done'"
            :style="replay ? { animationDelay: `${i * 0.6}s` } : undefined"
          />
        </template>
      </svg>
      <span v-else class="jp-write absolute inset-0 grid place-items-center text-[7rem] leading-none">{{
        literal
      }}</span>
    </div>

    <template v-if="strokes">
      <div class="flex items-center justify-between px-2">
        <a-button type="text" :disabled="step <= 1" aria-label="Nét trước" @click="go(-1)">
          <template #icon><LeftOutlined /></template>
        </a-button>
        <span class="text-sm">Nét {{ step }}/{{ total }}</span>
        <a-button type="text" :disabled="step >= total" aria-label="Nét sau" @click="go(1)">
          <template #icon><RightOutlined /></template>
        </a-button>
      </div>
      <a-button color="default" variant="filled" block @click="play">Xem viết lại</a-button>
    </template>
  </div>
</template>

<style scoped>
.stroke-order path {
  fill: none;
  stroke: currentColor;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.guide {
  opacity: 0.12;
}
.ink {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: draw 0.5s ease-in-out forwards;
}
@keyframes draw {
  to {
    stroke-dashoffset: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ink {
    animation: none;
    stroke-dashoffset: 0;
  }
}
</style>
