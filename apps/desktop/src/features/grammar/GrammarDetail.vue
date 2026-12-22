<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { useRoute, RouterLink } from "vue-router";
import { getDb } from "../../db/client";
import { getGrammarDetail } from "@nihongo/core/db/grammar.repo";
import { useBack } from "../../shared/useBack";
import GrammarContent from "./GrammarContent.vue";

const route = useRoute();
const { label: backLabel, goBack } = useBack({ path: "/grammar", label: "Ngữ pháp" });
const gId = Number(route.params.id);
const { data, isLoading, isError } = useQuery({
  queryKey: ["grammarDetail", gId],
  queryFn: () => getGrammarDetail(getDb(), gId),
});
</script>

<template>
  <p v-if="isLoading" class="text-muted">Đang tải…</p>
  <p v-else-if="!data">
    {{ isError ? "Không đọc được dữ liệu." : "Không tìm thấy mẫu ngữ pháp." }}
    <RouterLink to="/grammar" class="text-accent">← Quay lại</RouterLink>
  </p>
  <div v-else class="mx-auto max-w-2xl">
    <a href="#" class="text-sm text-accent" @click.prevent="goBack">← {{ backLabel }}</a>
    <GrammarContent :grammar="data" class="mt-2" />
  </div>
</template>
