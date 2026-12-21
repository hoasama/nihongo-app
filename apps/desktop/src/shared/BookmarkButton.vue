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
  <a-button
    color="default"
    variant="filled"
    :title="marked ? 'Bỏ lưu' : 'Lưu'"
    :aria-label="marked ? 'Bỏ lưu từ này' : 'Lưu từ này'"
    :aria-pressed="marked"
    @click="toggle"
  >
    <template #icon>
      <!-- Bộ icon antd không có hình dấu trang -->
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        class="size-5 text-accent!"
        :fill="marked ? 'currentColor' : 'none'"
        stroke="currentColor"
        stroke-width="2"
        stroke-linejoin="round"
      >
        <path d="M6 3h12v18l-6-5-6 5z" />
      </svg>
    </template>
  </a-button>
</template>
