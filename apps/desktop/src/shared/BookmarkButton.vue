<script setup lang="ts">
import { computed } from "vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { getDb } from "../db/client";
import { addBookmark, isBookmarked, removeBookmark } from "@nihongo/core/db/user.repo";
import type { ItemType } from "@nihongo/core/shared/types";

const props = defineProps<{ itemType: ItemType; itemId: number }>();
const emit = defineEmits<{ removed: [] }>();
const qc = useQueryClient();
const key = computed(() => ["bookmarked", props.itemType, props.itemId]);

const { data: marked } = useQuery({
  queryKey: key,
  queryFn: () => isBookmarked(getDb(), props.itemType, props.itemId),
});

async function toggle() {
  const wasMarked = marked.value;
  const queryKey = key.value; // giữ lại: props có thể đổi trong lúc chờ ghi
  if (wasMarked) await removeBookmark(getDb(), props.itemType, props.itemId);
  else await addBookmark(getDb(), props.itemType, props.itemId);
  qc.invalidateQueries({ queryKey });
  qc.invalidateQueries({ queryKey: ["bookmarks"] });
  qc.invalidateQueries({ queryKey: ["word-list"] }); // bộ lọc ★ ở Tra từ
  if (wasMarked) emit("removed");
}
</script>

<template>
  <button
    type="button"
    @click="toggle"
    :title="marked ? 'Bỏ lưu' : 'Lưu'"
    :aria-label="marked ? 'Bỏ lưu từ này' : 'Lưu từ này'"
    :aria-pressed="marked"
    class="text-xl text-amber-500 cursor-pointer motion-safe:hover:scale-110"
  >
    <span aria-hidden="true">{{ marked ? "★" : "☆" }}</span>
  </button>
</template>
