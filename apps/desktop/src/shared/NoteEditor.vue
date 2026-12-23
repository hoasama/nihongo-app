<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { CheckOutlined } from "@antdv-next/icons";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { getDb } from "../db/client";
import { getNote, saveNote } from "@nihongo/core/db/user.repo";
import type { ItemType } from "@nihongo/core/shared/types";

const props = defineProps<{ itemType: ItemType; itemId: number }>();
const qc = useQueryClient();

const { data } = useQuery({
  queryKey: computed(() => ["note", props.itemType, props.itemId]),
  queryFn: () => getNote(getDb(), props.itemType, props.itemId),
});

// Chữ đang gõ, chưa lưu xong. Nhớ kèm mục của nó để không hiện hay lưu nhầm sang mục khác.
const draft = ref<{ type: ItemType; id: number; body: string } | null>(null);
const text = computed({
  get: () => {
    const d = draft.value;
    return d && d.type === props.itemType && d.id === props.itemId ? d.body : (data.value ?? "");
  },
  set: (body) => (draft.value = { type: props.itemType, id: props.itemId, body }),
});

// Mục vừa lưu xong; icon "Đã lưu" ẩn đi khi lưu hỏng hoặc chuyển mục.
const savedKey = ref("");
const itemKey = computed(() => `${props.itemType}:${props.itemId}`);
const justSaved = computed(() => savedKey.value === itemKey.value);

// Lưu hỏng thì draft còn nguyên: chữ không mất, lần gõ hoặc chuyển mục sau sẽ lưu lại.
async function save() {
  const d = draft.value;
  if (!d) return;
  try {
    await saveNote(getDb(), d.type, d.id, d.body);
  } catch (e) {
    savedKey.value = "";
    throw e;
  }
  qc.setQueryData(["note", d.type, d.id], d.body);
  savedKey.value = `${d.type}:${d.id}`;
  if (draft.value === d) draft.value = null;
}
watch(draft, save); // ghi ngay: DB nằm trên máy, chờ thêm chỉ làm mất chữ khi app bị đóng
watch(itemKey, () => {
  savedKey.value = "";
  return save(); // lần trước lưu hỏng thì thử lại
});
onBeforeUnmount(save);
</script>

<template>
  <div class="mt-6">
    <div class="mb-2 flex items-center gap-2">
      <h3 class="n-label">Ghi chú</h3>
      <span role="status" class="flex">
        <CheckOutlined v-if="justSaved" class="text-sm! text-accent!" title="Đã lưu" aria-label="Đã lưu" />
      </span>
    </div>
    <a-textarea
      v-model:value="text"
      :rows="3"
      aria-label="Ghi chú"
      placeholder="Ghi chú cá nhân, tự lưu…"
    />
  </div>
</template>
