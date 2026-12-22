<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import { MenuFoldOutlined, MenuUnfoldOutlined } from "@antdv-next/icons";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { useIsFetching } from "@tanstack/vue-query";

const route = useRoute();
const router = useRouter();

// Thanh loading hiện khi còn query đang chạy (chuyển màn/menu/tab đều kích hoạt).
const isFetching = useIsFetching();

// Trạng thái thu gọn sidebar là UI thuần, nhớ bằng localStorage (không cần lưu DB).
const collapsed = ref(localStorage.getItem("siderCollapsed") === "1");
watch(collapsed, (v) => localStorage.setItem("siderCollapsed", v ? "1" : "0"));

function ico(char: string) {
  return () => h("span", { class: "nav-ico jp" }, char);
}

const items = [
  { key: "/", label: "Tra từ", icon: ico("辞") },
  { key: "/kanji", label: "Kanji", icon: ico("漢") },
  { key: "/grammar", label: "Ngữ pháp", icon: ico("文") },
  { key: "/conjugation", label: "Chia thể", icon: ico("活") },
  { key: "/read", label: "Luyện đọc", icon: ico("読") },
  { key: "/review", label: "Flashcard", icon: ico("覚") },
  { key: "/saved", label: "Đã lưu", icon: ico("保") },
  { key: "/settings", label: "Cài đặt", icon: ico("設") },
];

// Khớp menu đang chọn theo path hiện tại.
const selectedKeys = computed(() => {
  const p = route.path;
  if (p === "/" || p.startsWith("/word")) return ["/"];
  if (p.startsWith("/review")) return ["/review"];
  if (p.startsWith("/read")) return ["/read"];
  if (p.startsWith("/kanji")) return ["/kanji"];
  if (p.startsWith("/grammar")) return ["/grammar"];
  if (p.startsWith("/conjugation")) return ["/conjugation"];
  if (p.startsWith("/saved")) return ["/saved"];
  if (p.startsWith("/settings")) return ["/settings"];
  return [];
});

function onClick({ key }: { key: string }) {
  if (key !== route.path) router.push(key);
}
</script>

<template>
  <a-layout class="h-full">
    <a-layout-sider
      :collapsed="collapsed"
      :width="240"
      theme="dark"
      class="app-sider flex flex-col px-3 py-4"
    >
      <div
        class="flex items-center pt-1 pb-[18px]"
        :class="collapsed ? 'justify-center' : 'justify-between px-2.5'"
      >
        <div v-if="!collapsed" class="jp min-w-0 overflow-hidden whitespace-nowrap text-[28px] font-bold leading-[1.1] text-white">日本語</div>
        <button
          type="button"
          class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-lg text-side-text hover:bg-white/10 hover:text-white"
          :aria-label="collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'"
          :title="collapsed ? 'Mở rộng' : 'Thu gọn'"
          @click="collapsed = !collapsed"
        >
          <MenuUnfoldOutlined v-if="collapsed" />
          <MenuFoldOutlined v-else />
        </button>
      </div>
      <a-menu
        theme="dark"
        mode="inline"
        :items="items"
        :selected-keys="selectedKeys"
        @click="onClick"
      />
      <RouterLink
        v-if="!collapsed"
        to="/about"
        class="mt-auto overflow-hidden whitespace-nowrap px-3 pt-3 pb-0.5 text-xs text-side-text! hover:text-white!"
        >Nguồn dữ liệu</RouterLink
      >
    </a-layout-sider>

    <!-- key theo path: trang mới luôn mở từ đầu; chỉ đổi ?query (Chia thể) thì giữ nguyên trang -->
    <a-layout-content :key="route.path" class="relative h-full overflow-auto px-7 py-6">
      <div v-if="isFetching" class="top-loading" />
      <RouterView />
    </a-layout-content>
  </a-layout>
</template>

<style scoped>
/* Chỉ giữ CSS cho phần :deep() vào nội bộ antd (utility không nhắm được) */
.app-sider :deep(.ant-layout-sider-children) {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.app-sider :deep(.ant-menu) {
  border-inline-end: 0;
  background: transparent;
}
/* antd căn giữa icon thu gọn theo cỡ 18px; ô .nav-ico rộng 24px nên tự căn lại */
.app-sider :deep(.ant-menu-inline-collapsed > .ant-menu-item) {
  padding-inline: 12px; /* (ô menu 48px - icon 24px) / 2 */
}
</style>
