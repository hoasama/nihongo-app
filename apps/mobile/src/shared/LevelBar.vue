<script setup lang="ts">
// Thanh tiến độ của một cấp. Có `known` thì tách phần đã thuộc khỏi phần đang học.
defineProps<{ label: string; total: number; started: number; known?: number }>();
</script>

<template>
  <div>
    <div class="row">
      <span class="label">{{ label }}</span>
      <span class="muted">Đã học <b>{{ started }}</b> / {{ total }} <span v-if="known" class="tag">{{ known }} thuộc</span></span>
    </div>
    <div class="bar" aria-hidden="true">
      <i v-if="known ?? started" class="known" :style="{ width: `${((known ?? started) / (total || 1)) * 100}%` }" />
      <i v-if="known !== undefined && started > known" class="learning" :style="{ width: `${((started - known) / (total || 1)) * 100}%` }" />
    </div>
  </div>
</template>

<style scoped>
.row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 12px; }
.label { font-weight: 600; }
.row .muted { font-size: 14px; }
b { color: var(--text); }
.tag { display: inline-block; margin-left: 4px; background: var(--acc-bg); color: var(--acc-fg); }
.bar { display: flex; height: 10px; margin-top: 4px; border-radius: 5px; overflow: hidden; background: var(--line); }
/* Mới học vài mục trên hàng trăm thì vẫn phải nhìn thấy. */
.bar i { min-width: 12px; }
.known { background: var(--btn); }
.learning { background: var(--muted); }
</style>
