<script setup lang="ts">
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { toastController } from "@ionic/vue";
import { addBookmark, isBookmarked, removeBookmark } from "@nihongo/core/db/user.repo";
import type { ItemType } from "@nihongo/core/shared/types";
import { getDb } from "../db/client";
import Icon from "./Icon.vue";
import { NOUN } from "./constants";

const props = defineProps<{ type: ItemType; id: number }>();
const qc = useQueryClient();
const { data: marked } = useQuery({
  queryKey: ["bookmarked", props.type, props.id],
  queryFn: () => isBookmarked(getDb(), props.type, props.id),
});
const { mutate: toggle, isPending } = useMutation({
  mutationFn: () => (marked.value ? removeBookmark : addBookmark)(getDb(), props.type, props.id),
  onSuccess: () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["bookmarked", props.type, props.id] }),
      qc.invalidateQueries({ queryKey: ["bookmarks"] }),
      qc.invalidateQueries({ queryKey: ["srs-decks"] }),
    ]),
  onError: () => {
    // Không chờ thông báo, để nút bấm lại được ngay.
    void toastController
      .create({ message: "Chưa lưu được thay đổi. Hãy bấm lại nút lưu.", duration: 5000, position: "top" })
      .then((t) => t.present());
  },
});
</script>

<template>
  <button
    type="button"
    class="ico mark"
    :disabled="marked === undefined || isPending"
    :aria-label="`${marked ? 'Bỏ lưu' : 'Lưu'} ${NOUN[type]} này`"
    @click="toggle()"
  >
    <Icon name="bookmark" :filled="marked" />
  </button>
</template>

<style scoped>
.mark { color: var(--accent); }
</style>
