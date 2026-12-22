<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { useRoute, RouterLink } from "vue-router";
import { getDb } from "../../db/client";
import { getWordDetail } from "@nihongo/core/db/words.repo";
import { useBack } from "../../shared/useBack";
import WordContent from "./WordContent.vue";

const route = useRoute();
const { label: backLabel, goBack } = useBack({ path: "/", label: "Tra từ" });
const wordId = Number(route.params.id);
const { data, isLoading, isError } = useQuery({
  queryKey: ["word", wordId],
  queryFn: () => getWordDetail(getDb(), wordId),
});
</script>

<template>
  <p v-if="isLoading" class="text-muted">Đang tải…</p>
  <p v-else-if="!data">
    {{ isError ? "Không đọc được dữ liệu." : "Không tìm thấy từ." }}
    <RouterLink to="/" class="text-accent">← Quay lại</RouterLink>
  </p>
  <div v-else class="mx-auto max-w-2xl">
    <a href="#" class="text-sm text-accent" @click.prevent="goBack">← {{ backLabel }}</a>
    <WordContent :word="data" show-pos class="mt-2" />
  </div>
</template>
