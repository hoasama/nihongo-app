<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { getNote, saveNote } from "@nihongo/core/db/user.repo";
import type { ItemType } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
import Icon from "./Icon.vue";

const props = defineProps<{ type: ItemType; id: number }>();
const qc = useQueryClient();
const key = ["note", props.type, props.id];
const { data } = useQuery({ queryKey: key, queryFn: () => getNote(getDb(), props.type, props.id) });

const draft = ref<string | null>(null); // chữ đang gõ, chưa lưu xong
const opened = ref(false); // đã mở thì giữ nguyên, kể cả khi xoá hết chữ
const status = ref<"" | "saved" | "failed">("");
const area = ref<HTMLTextAreaElement>();
const text = computed(() => draft.value ?? data.value ?? "");
watch(data, (body) => { if (body) opened.value = true; }, { immediate: true });

async function open() {
  opened.value = true;
  await nextTick();
  area.value?.focus();
}
function onInput(e: Event) {
  draft.value = (e.target as HTMLTextAreaElement).value;
  void save(); // ghi ngay: DB nằm trên máy, chờ thêm chỉ làm mất chữ khi app bị đóng
}
async function save() {
  const body = draft.value;
  if (body === null) return;
  try {
    await saveNote(getDb(), props.type, props.id, body);
    qc.setQueryData(key, body);
    status.value = "saved";
    if (draft.value === body) draft.value = null;
  } catch {
    status.value = "failed"; // draft còn nguyên nên chữ không mất
  }
}
onBeforeUnmount(save);
</script>

<template>
  <button v-if="!opened" type="button" class="add" @click="open">+ Thêm ghi chú</button>
  <template v-else>
    <div class="title">
      <h2 class="h2">Ghi chú</h2>
      <span role="status"><span v-if="status === 'saved'" role="img" aria-label="Đã lưu"><Icon name="done" :size="18" /></span></span>
    </div>
    <textarea ref="area" class="card" rows="3" aria-label="Ghi chú" placeholder="Ghi chú cá nhân, tự lưu…" :value="text" @input="onInput" @blur="save" />
    <p v-if="status === 'failed'" role="alert">Chưa lưu được ghi chú. Hãy sửa lại một chữ để lưu lại.</p>
  </template>
</template>

<style scoped>
.add { display: block; margin-top: 24px; min-height: 44px; padding: 0 16px; border: 1px dashed var(--line2); border-radius: 12px; color: var(--accent); font-weight: 500; }
textarea { display: block; width: 100%; padding: 12px 16px; border: 0; color: var(--text); font: inherit; font-size: 16px; resize: vertical; }
textarea::placeholder { color: var(--muted); opacity: 1; }
.title { display: flex; align-items: center; gap: 6px; margin: 24px 0 10px; }
.title .h2 { margin: 0; }
.title span { display: flex; color: var(--accent); }
p { margin: 4px; font-size: 14px; }
</style>
