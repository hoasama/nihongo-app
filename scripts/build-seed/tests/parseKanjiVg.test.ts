// @vitest-environment node
import { describe, it, expect } from "vitest";
import { parseKanjiVg } from "../src/parseKanjiVg";

const xml = `<kanjivg>
<kanji id="kvg:kanji_04e8c">
<g id="kvg:04e8c" kvg:element="二">
	<path id="kvg:04e8c-s2" kvg:type="㇐" d="M2,2"/>
	<path id="kvg:04e8c-s1" kvg:type="㇐" d="M1,1"/>
</g>
</kanji>
<kanji id="kvg:kanji_04e8c-Kaisho">
<g><path id="kvg:04e8c-Kaisho-s1" d="M9,9"/></g>
</kanji>
</kanjivg>`;

describe("parseKanjiVg", () => {
  it("lấy path theo số thứ tự nét, bỏ biến thể", () => {
    const m = parseKanjiVg(xml);
    expect(m.size).toBe(1);
    expect(m.get("二")).toEqual(["M1,1", "M2,2"]);
  });
});
