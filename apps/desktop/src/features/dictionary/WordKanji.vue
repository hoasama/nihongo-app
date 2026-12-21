<script setup lang="ts">
// Các chữ Hán có trong từ, bấm để mở trang chi tiết kanji.
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { RightOutlined } from "@antdv-next/icons";
import { getWordKanji } from "@nihongo/core/db/kanji.repo";
import { getDb } from "../../db/client";

const props = defineProps<{ wordId: number }>();
const { data: kanji } = useQuery({
  queryKey: computed(() => ["word-kanji", props.wordId]),
  queryFn: () => getWordKanji(getDb(), props.wordId),
});
</script>

<template>
  <div v-if="kanji?.length" class="mt-6">
    <h3 class="mb-2 n-label">Chữ Hán trong từ</h3>
    <div class="flex flex-wrap gap-2">
      <RouterLink v-for="k in kanji" :key="k.id" :to="`/kanji/${k.id}`" custom v-slot="{ href, navigate }">
        <!-- Chỉ hiện hai nghĩa đầu (từ có trên 2 chữ Hán: một nghĩa) cho gọn; rê chuột để xem đủ nghĩa -->
        <a-button
          color="default"
          variant="filled"
          :href="href"
          :title="k.meaning_vi || k.meaning_en || undefined"
          class="h-auto! gap-2.5! px-3! py-1.5! text-left!"
          @click="navigate"
        >
          <span class="jp-write text-2xl leading-none">{{ k.literal }}</span>
          <span class="min-w-0 leading-tight">
            <span v-if="k.han_viet" class="block text-sm leading-tight font-semibold">{{
              k.han_viet.split(",")[0].toLocaleUpperCase("vi")
            }}</span>
            <span class="block max-w-32 truncate text-xs text-muted">{{
              (k.meaning_vi || k.meaning_en)?.split(/[;,]\s*/).slice(0, kanji.length > 2 ? 1 : 2).join(", ")
            }}</span>
          </span>
          <RightOutlined class="text-xs! text-muted!" />
        </a-button>
      </RouterLink>
    </div>
  </div>
</template>
