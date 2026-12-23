<script setup lang="ts">
// Nội dung chi tiết một mẫu ngữ pháp, dùng ở cột phải trang Ngữ pháp và trang /grammar/:id.
import { computed } from "vue";
import type { GrammarDetail } from "@nihongo/core/shared/types";
import BookmarkButton from "../../shared/BookmarkButton.vue";
import ExampleItem from "../../shared/ExampleItem.vue";
import NoteEditor from "../../shared/NoteEditor.vue";
import LevelTag from "../../shared/LevelTag.vue";
import GrammarStructure from "./GrammarStructure.vue";
import { formsOf, highlightsOf, splitExplanation } from "@nihongo/core/grammar/pattern";

const props = defineProps<{ grammar: GrammarDetail }>();
const points = computed(() => splitExplanation(props.grammar.explanation_vi ?? ""));
const forms = computed(() => formsOf(props.grammar.title));
const highlight = computed(() => highlightsOf(props.grammar.title));
</script>

<template>
  <div>
    <div class="flex items-center gap-4">
      <div class="flex min-w-0 flex-1 items-center gap-3">
        <h2 class="jp n-title">{{ grammar.title }}</h2>
        <LevelTag :level="grammar.jlpt_level" class="shrink-0" />
      </div>
      <BookmarkButton item-type="grammar" :item-id="grammar.id" class="shrink-0" />
    </div>

    <p v-if="grammar.meaning_vi" class="n-subtitle">{{ grammar.meaning_vi }}</p>

    <div v-if="grammar.structure || points.length" class="mt-6">
      <h3 class="mb-2 n-label">Cấu trúc</h3>
      <GrammarStructure v-if="grammar.structure" :structure="grammar.structure" />
      <ul v-if="points.length" class="mt-3 list-disc space-y-1.5 pl-5">
        <li v-for="p in points" :key="p">{{ p }}</li>
      </ul>
    </div>

    <div v-if="forms.length" class="mt-6">
      <h3 class="mb-2 n-label">Các thể</h3>
      <div class="n-card overflow-hidden">
        <table class="w-full">
          <tbody class="divide-y divide-line">
            <tr v-for="f in forms" :key="f.label" class="align-top">
              <td class="px-4 py-2 text-muted">{{ f.label }}</td>
              <td class="jp px-4 py-2 font-bold text-accent">{{ f.form }}</td>
              <td class="jp px-4 py-2">{{ f.example }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="grammar.examples.length > 0" class="mt-6">
      <h3 class="mb-2 n-label">Ví dụ</h3>
      <ul class="space-y-4">
        <ExampleItem
          v-for="(ex, i) in grammar.examples"
          :key="i"
          :jp="ex.jp"
          :furigana="ex.furigana"
          :translation="ex.vi"
          :highlight="highlight"
        />
      </ul>
    </div>

    <NoteEditor item-type="grammar" :item-id="grammar.id" />
  </div>
</template>
