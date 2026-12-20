// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import StrokeOrder from "../StrokeOrder.vue";

// a-button đăng ký global trong app → stub thành <button> có emit click.
const AButton = {
  props: ["disabled"],
  emits: ["click"],
  template: `<button :disabled="disabled" @click="$emit('click')"><slot /></button>`,
};
const mountIt = () =>
  mount(StrokeOrder, {
    props: { strokes: ["M1,1", "M2,2"], literal: "二" },
    global: { components: { AButton } },
  });

describe("StrokeOrder", () => {
  it("vẽ từng nét theo thứ tự, bấm Xem viết lại thì render lại", async () => {
    const w = mountIt();
    const ink = w.findAll("path.ink");
    expect(ink.map((p) => p.attributes("d"))).toEqual(["M1,1", "M2,2"]);
    expect(ink[1].attributes("style")).toContain("animation-delay: 0.6s");
    expect(w.find("svg").attributes("aria-label")).toContain("2 nét");
    expect(w.text()).toContain("Nét 2/2");

    const before = w.find("svg").element;
    await w.findAll("button").at(-1)!.trigger("click");
    expect(w.find("svg").element).not.toBe(before);
  });

  it("‹ lùi một nét: chỉ còn nét 1, chạy hiệu ứng không trễ", async () => {
    const w = mountIt();
    await w.find('button[aria-label="Nét trước"]').trigger("click");
    expect(w.text()).toContain("Nét 1/2");
    const ink = w.findAll("path.ink");
    expect(ink.map((p) => p.attributes("d"))).toEqual(["M1,1"]);
    expect(ink[0].attributes("style")).toBeUndefined();
    expect(w.find('button[aria-label="Nét trước"]').attributes("disabled")).toBeDefined();
  });
});
