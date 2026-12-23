import { useStudyQueue as useQueue } from "@nihongo/core/srs/useStudyQueue";
import { getDb } from "../../db/client";
import { useSettings } from "../../shared/settingsStore";

export const useStudyQueue = (deckId: number) => useQueue(getDb(), deckId, useSettings().srsNewPerDay);
