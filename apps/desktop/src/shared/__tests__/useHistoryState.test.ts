import { afterEach, expect, it } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useHistoryState } from "../useHistoryState";

afterEach(() => window.history.replaceState(null, ""));

it("nhớ các ref trong mục lịch sử và khôi phục khi quay lại, không đụng state khác", async () => {
  window.history.replaceState({ back: "/" }, "");
  const first = effectScope();
  await first.run(async () => {
    const level = ref("N5");
    useHistoryState("kanji", { level });
    expect(level.value).toBe("N5");
    level.value = "N1";
    await nextTick();
  });
  first.stop();
  expect(window.history.state).toEqual({ back: "/", kanji: { level: "N1" } });

  effectScope().run(() => {
    const level = ref("N5");
    useHistoryState("kanji", { level });
    expect(level.value).toBe("N1");
  });
});
