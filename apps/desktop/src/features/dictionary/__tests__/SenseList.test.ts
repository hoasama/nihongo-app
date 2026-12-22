import { expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SenseList from "../SenseList.vue";

const senses = (...en: string[]) => en.map((gloss_en) => ({ part_of_speech: null, gloss_en, gloss_vi: null }));

it("chỉ hiện nghĩa đầu, bấm để xem hết, sang từ khác thì thu gọn lại", async () => {
  const w = mount(SenseList, { props: { senses: senses("a", "b", "c") } });
  const items = () => w.findAll("li > div").map((li) => li.text());
  expect(items()).toEqual(["a"]);
  expect(w.find("button").text()).toBe("Xem thêm 2 nghĩa");

  await w.find("button").trigger("click");
  expect(items()).toEqual(["a", "b", "c"]);
  expect(w.find("button").text()).toBe("Thu gọn");

  await w.setProps({ senses: senses("x", "y") });
  expect(items()).toEqual(["x"]);

  await w.setProps({ senses: senses("một nghĩa") });
  expect(w.find("button").exists()).toBe(false);
});
