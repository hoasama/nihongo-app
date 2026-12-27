import { useQuery } from "@tanstack/vue-query";
import { getGrammarDetail, listGrammar } from "@nihongo/core/db/grammar.repo";
import { listGrammarCards } from "@nihongo/core/db/srs.repo";
import { getSetting } from "@nihongo/core/db/user.repo";
import { getDb } from "../db/client";
import { LEVELS } from "./constants";

/** Mẫu đầu tiên chưa đánh dấu đã học, từ cấp của mẫu mở gần nhất (GrammarPage ghi lại) trở lên. */
export const useNextGrammar = () =>
  useQuery({
    queryKey: ["grammar-cards", "next"],
    queryFn: async () => {
      const id = Number(await getSetting(getDb(), "lastGrammarId"));
      const g = id ? await getGrammarDetail(getDb(), id) : null;
      if (!g) return null;
      const learned = new Set((await listGrammarCards(getDb())).map((c) => c.item_id));
      for (const { value } of LEVELS.slice(LEVELS.findIndex((l) => l.value === g.jlpt_level))) {
        const list = await listGrammar(getDb(), value);
        const i = list.findIndex((x) => !learned.has(x.id));
        if (i >= 0) return { ...list[i], lesson: i + 1 };
      }
      return null;
    },
  });
