import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { toRomaji } from "wanakana";
import { parseJmdictEntry } from "./parseJmdict";
import { parseKanjidicChar } from "./parseKanjidic";
import { parseKanjiVg } from "./parseKanjiVg";
import {
  matchJlpt,
  parseOpenJlpt,
  parseOpenJlptKanji,
  resolveFurigana,
  type OpenJlptEntry,
} from "./parseOpenJlpt";
import { type JlptLevel } from "./jlptLevels";
import { assignViMeanings, parseHomonyms, parseKanjiVi, parseSentencesVi, parseViMeanings } from "./parseViMeanings";

const here = dirname(fileURLToPath(import.meta.url));
const base = join(here, ".."); // scripts/build-seed
const SAMPLE = process.env.SEED_SAMPLE === "1";

const fx = (f: string) => join(base, "tests/fixtures", f);
const raw = (f: string) => join(base, "raw", f);

const paths = {
  schema: join(here, "schema.sql"),
  out: join(base, "seed.sqlite"),
  // Thứ tự nạp quyết định id ngữ pháp (bookmark, ghi chú lưu theo id): chỉ thêm file mới vào CUỐI.
  grammar: ["n5", "n4", "n3", "n5-openjlpt", "n2", "n1"].map((l) => join(base, `content/grammar-${l}.json`)),
  jmdict: SAMPLE ? fx("jmdict-sample.xml") : raw("JMdict_e.xml"),
  kanjidic: SAMPLE ? fx("kanjidic-sample.xml") : raw("kanjidic2.xml"),
  // OpenJLPT: nguồn cấp JLPT + câu ví dụ cho từ vựng. Giữ thứ tự N5 → N1 (cấp thấp thắng khi trùng).
  openjlpt: SAMPLE
    ? [fx("openjlpt-sample.json")]
    : ["n5", "n4", "n3", "n2", "n1"].map((l) => raw(`openjlpt-${l}.json`)),
  // OpenJLPT kanji: nguồn cấp JLPT cho kanji (thay KANJIDIC2 old-jlpt).
  openjlptKanji: SAMPLE
    ? [fx("openjlpt-kanji-sample.json")]
    : ["n5", "n4", "n3", "n2", "n1"].map((l) => raw(`openjlpt-kanji-${l}.json`)),
  // Nghĩa tiếng Việt (khớp theo kanji + kana). File đứng trước thắng khi trùng: viết tay > dịch tự động.
  vi: ["vi-curated", "vi-auto", "vi-llm", "vi-llm-n2n1"].map((f) => join(base, `content/${f}.tsv`)),
  homonyms: join(base, "content/vi-homonyms.tsv"),
  sentencesVi: join(base, "content/sentences-vi.tsv"),
  // Nghĩa tiếng Việt cho kanji (+ âm Hán-Việt sửa tay khi KANJIDIC2 sai).
  kanjiVi: join(base, "content/kanji-vi.tsv"),
  // Thứ tự nét (KanjiVG, file gộp kanjivg-YYYYMMDD.xml). Thiếu file → kanji không có animation nét.
  kanjivg: raw("kanjivg.xml"),
};

function readIf(path: string): string | null {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

interface GrammarItem {
  id: number;
  title: string;
  jlpt_level: string;
  structure?: string;
  meaning_vi?: string;
  explanation_vi?: string;
  examples?: { jp: string; furigana?: string; vi: string }[];
}

function main() {
  if (existsSync(paths.out)) rmSync(paths.out);
  const db = new DatabaseSync(paths.out);
  db.exec(readFileSync(paths.schema, "utf8"));

  // node:sqlite không có db.transaction() — tự bọc BEGIN/COMMIT.
  const tx = (fn: () => void) => {
    db.exec("BEGIN");
    try {
      fn();
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };

  // OpenJLPT: gộp entry từ các file cấp.
  const openJlptEntries: OpenJlptEntry[] = [];
  for (const p of paths.openjlpt) {
    const txt = readIf(p);
    if (txt) openJlptEntries.push(...parseOpenJlpt(txt));
  }

  // Cấp kanji: từ OpenJLPT kanji (thay KANJIDIC2 old-jlpt). File xếp N5 → N1, cấp thấp thắng khi trùng.
  const kanjiLevel = new Map<string, JlptLevel>();
  for (const p of paths.openjlptKanji) {
    const txt = readIf(p);
    if (!txt) continue;
    for (const k of parseOpenJlptKanji(txt)) {
      if (!kanjiLevel.has(k.character)) kanjiLevel.set(k.character, k.level);
    }
  }

  const viMeaning = new Map<string, string>();
  for (const p of paths.vi) {
    const txt = readIf(p);
    if (!txt) continue;
    for (const [k, v] of parseViMeanings(txt)) if (!viMeaning.has(k)) viMeaning.set(k, v);
  }

  const stats = {
    words: 0,
    senses: 0,
    sensesVi: 0,
    kanji: 0,
    sentences: 0,
    sentencesVi: 0,
    sentenceLinks: 0,
    grammar: 0,
    links: 0,
  };

  // --- Words + senses + FTS ---
  const insWord = db.prepare(
    "INSERT INTO words (id, headword, reading_kana, reading_romaji, jlpt_level, is_common, freq_rank) VALUES (?,?,?,?,?,?,?)",
  );
  const insSense = db.prepare(
    "INSERT INTO senses (word_id, part_of_speech, gloss_en, gloss_vi, order_idx) VALUES (?,?,?,?,?)",
  );
  const insFts = db.prepare(
    "INSERT INTO words_fts (headword, reading_kana, reading_romaji, gloss_en, gloss_vi, word_id) VALUES (?,?,?,?,?,?)",
  );
  const wordIdByHeadword = new Map<string, number>();
  let wordIdOf = new Map<OpenJlptEntry, number>();
  const readingById = new Map<number, string>();
  const jmdictXml = readIf(paths.jmdict);
  if (jmdictXml) {
    const words = parseJmdictEntry(jmdictXml);
    // words.id = ent_seq: bookmark/thẻ SRS của người dùng lưu id này, nên id phải giữ nguyên giữa các lần build.
    if (words.some((w) => !Number.isInteger(w.ent_seq)))
      throw new Error("JMdict thiếu <ent_seq>: tải lại JMdict_e.gz bản gốc (xem raw/README.md).");
    const homonyms = parseHomonyms(readIf(paths.homonyms) ?? "");
    const byId = new Map(words.map((w) => [w.ent_seq, w]));
    const kanjiForm = new Map<number, string>(); // cách viết bị thay bằng kana (段々 → だんだん), vẫn phải tìm ra được
    const { levels, idOf, kanaForm } = matchJlpt(words, openJlptEntries, homonyms);
    wordIdOf = idOf;
    for (const [id, h] of homonyms) {
      if (byId.has(id)) kanaForm.set(id, h.headword);
      else if (!SAMPLE) throw new Error(`vi-homonyms.tsv: không có mục ${id} (${h.headword}) trong JMdict.`);
    }
    for (const [id, form] of kanaForm) {
      const w = byId.get(id)!;
      if (w.headword !== form) kanjiForm.set(id, w.headword);
      w.headword = form;
    }
    const { byIdx: viByIdx, missed: viMissed, others } = assignViMeanings(words, viMeaning, homonyms, levels, kanjiForm);
    if (viMissed.length)
      console.log(`Nghĩa Việt không khớp từ JMdict nào (${viMissed.length}):`, viMissed.join(", "));
    const noVi: string[] = [];
    tx(() => {
      for (const [wi, w] of words.entries()) {
        const romaji = toRomaji(w.reading_kana);
        const id = w.ent_seq;
        const level = levels.get(id) ?? null;
        // Một nghĩa Việt gộp cho cả từ → gắn vào nghĩa đầu tiên; các nghĩa sau vẫn chỉ có tiếng Anh.
        const vi = viByIdx.get(wi) ?? null;
        insWord.run(id, w.headword, w.reading_kana, romaji, level, w.is_common ? 1 : 0, w.freq_rank);
        // Chữ Hán liên kết với từ JLPT, không phải từ đồng âm hiếm.
        if (!others.has(wi)) wordIdByHeadword.set(w.headword, id);
        if (level && !vi) noVi.push(`${level} ${w.headword}|${w.reading_kana}`);
        readingById.set(id, w.reading_kana);
        stats.words++;
        const glossEn: string[] = [];
        if (!SAMPLE && homonyms.has(id) && !(level && vi))
          throw new Error(`vi-homonyms.tsv: mục ${id} (${w.headword}) thiếu ${level ? "nghĩa Việt" : "cấp JLPT"}, kiểm tra cách viết.`);
        w.senses.forEach((s, i) => {
          insSense.run(id, s.part_of_speech, s.gloss_en, i === 0 ? vi : null, i);
          glossEn.push(s.gloss_en);
          stats.senses++;
          if (i === 0 && vi) stats.sensesVi++;
        });
        insFts.run(
          kanjiForm.has(id) ? `${w.headword} ${kanjiForm.get(id)}` : w.headword,
          w.reading_kana,
          romaji,
          glossEn.join("; "),
          vi,
          id,
        );
      }
    });
    if (!SAMPLE && noVi.length) console.log(`Từ JLPT chưa có nghĩa Việt (${noVi.length}):`, noVi.join(", "));
    // Đảo ngược để mục ghi trước trong file thắng.
    for (const [id, h] of [...homonyms].reverse()) if (byId.has(id)) wordIdByHeadword.set(h.headword, id);
  }

  // --- Kanji ---
  const insKanji = db.prepare(
    "INSERT OR IGNORE INTO kanji (id, literal, grade, jlpt_level, stroke_count, radical, on_readings, kun_readings, meaning_en, meaning_vi, han_viet, freq_rank, strokes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
  );
  const kanjiVi = parseKanjiVi(readIf(paths.kanjiVi) ?? "");
  const strokes = parseKanjiVg(readIf(paths.kanjivg) ?? "");
  const kanjiIdByLiteral = new Map<string, number>();
  const kanjiXml = readIf(paths.kanjidic);
  if (kanjiXml) {
    const kanji = parseKanjidicChar(kanjiXml);
    tx(() => {
      for (const k of kanji) {
        const level = kanjiLevel.get(k.literal) ?? null;
        const vi = kanjiVi.get(k.literal);
        // kanji.id = mã Unicode của chữ: cố định mãi, như words.id = ent_seq.
        const id = k.literal.codePointAt(0)!;
        const info = insKanji.run(
          id,
          k.literal,
          k.grade,
          level,
          k.stroke_count,
          k.radical,
          k.on_readings,
          k.kun_readings,
          k.meaning_en,
          vi?.meaning ?? null,
          vi?.hanViet !== undefined ? vi.hanViet : k.han_viet || null,
          k.freq_rank,
          strokes.has(k.literal) ? JSON.stringify(strokes.get(k.literal)) : null,
        );
        if (info.changes > 0) {
          kanjiIdByLiteral.set(k.literal, id);
          stats.kanji++;
        }
      }
    });
  }

  // --- kanji_words: liên kết kanji ↔ từ chứa nó ---
  const insLink = db.prepare(
    "INSERT OR IGNORE INTO kanji_words (kanji_id, word_id) VALUES (?,?)",
  );
  tx(() => {
    for (const [headword, wordId] of wordIdByHeadword) {
      const seen = new Set<string>();
      for (const ch of headword) {
        if (seen.has(ch)) continue;
        seen.add(ch);
        const kanjiId = kanjiIdByLiteral.get(ch);
        if (kanjiId) {
          insLink.run(kanjiId, wordId);
          stats.links++;
        }
      }
    }
  });

  // --- Sentences (ví dụ OpenJLPT) + sentence_words (link theo jmdict_id) ---
  const insSentence = db.prepare(
    "INSERT INTO sentences (jp_text, furigana, translation_en, translation_vi, source) VALUES (?,?,?,?,?)",
  );
  const insSentLink = db.prepare(
    "INSERT OR IGNORE INTO sentence_words (sentence_id, word_id) VALUES (?,?)",
  );
  const sentencesVi = parseSentencesVi(readIf(paths.sentencesVi) ?? "");
  const usedVi = new Set<string>();
  // Dedup câu theo source (một câu có thể là ví dụ của nhiều từ).
  const sentenceIdBySource = new Map<string, number>();
  tx(() => {
    for (const e of openJlptEntries) {
      const wordId = wordIdOf.get(e);
      if (!wordId) continue; // không có trong JMdict → bỏ (câu sẽ thành mồ côi)
      for (const ex of e.examples) {
        const source = ex.tatoeba_id != null ? `tatoeba:${ex.tatoeba_id}` : null;
        let sentId: number | undefined =
          source != null ? sentenceIdBySource.get(source) : undefined;
        if (sentId === undefined) {
          const vi = sentencesVi.get(ex.ja) ?? null;
          if (vi) usedVi.add(ex.ja);
          sentId = Number(
            insSentence.run(ex.ja, ex.furigana && resolveFurigana(ex.furigana, readingById), ex.en, vi, source).lastInsertRowid,
          );
          if (source != null) sentenceIdBySource.set(source, sentId);
          stats.sentences++;
        }
        if (insSentLink.run(sentId, wordId).changes > 0) stats.sentenceLinks++;
      }
    }
  });

  stats.sentencesVi = usedVi.size;
  const unusedVi = [...sentencesVi.keys()].filter((jp) => !usedVi.has(jp));
  if (!SAMPLE && unusedVi.length) console.log(`Câu dịch không khớp câu ví dụ nào (${unusedVi.length}):`, unusedVi.join(" "));

  // --- Grammar (biên soạn) ---
  const insGrammar = db.prepare(
    "INSERT INTO grammar (id, title, jlpt_level, structure, meaning_vi, explanation_vi, examples_json) VALUES (?,?,?,?,?,?,?)",
  );
  for (const path of paths.grammar) {
    const grammarRaw = readIf(path);
    if (!grammarRaw) continue;
    const items = JSON.parse(grammarRaw) as GrammarItem[];
    tx(() => {
      for (const g of items) {
        // Thẻ ôn, bookmark, ghi chú lưu id này: mẫu mới lấy id lớn nhất + 1, không đổi id cũ.
        if (!Number.isInteger(g.id)) throw new Error(`${path}: mẫu ${g.title} thiếu id.`);
        insGrammar.run(
          g.id,
          g.title,
          g.jlpt_level,
          g.structure ?? null,
          g.meaning_vi ?? null,
          g.explanation_vi ?? null,
          JSON.stringify(g.examples ?? []),
        );
        stats.grammar++;
      }
    });
  }

  db.exec("VACUUM");
  db.close();

  console.log(`seed.sqlite build xong (${SAMPLE ? "SAMPLE" : "FULL"}):`, stats);  console.log("→", paths.out);
}

main();
