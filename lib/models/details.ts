import type { ModelInfo } from "@/lib/contract";

export type Skill = "code" | "math" | "writing";
/** Extra facts about a model that the contract doesn't include. Used by the model picker, Auto mode, and the spending limit. */
export type ModelDetails = {
  /** 1 is light and quick, 3 is the strongest. */
  strength: 1 | 2 | 3;
  /** US dollars per million tokens. */
  inputPrice: number;
  outputPrice: number;
  goodAt: Skill[];
};

/**
 * Add an entry for each real model, using its id from /api/models. A model without one still works:
 * its price is shown as unknown, and it can't be used while a spending limit is on (unless it is free).
 */
const DETAILS: Record<string, ModelDetails> = {
  // Invented numbers for the preview. They say nothing about the real AIs, and nothing is ever charged.
  "demo/quick": { strength: 1, inputPrice: 0, outputPrice: 0, goodAt: [] },
  "demo/writer": { strength: 3, inputPrice: 3, outputPrice: 15, goodAt: ["writing"] },
  "demo/thinker": { strength: 2, inputPrice: 0, outputPrice: 0, goodAt: ["math"] },
  "demo/coder": { strength: 3, inputPrice: 2, outputPrice: 8, goodAt: ["code"] },
  "demo/tiny": { strength: 1, inputPrice: 0, outputPrice: 0, goodAt: [] },
  "demo/max": { strength: 3, inputPrice: 10, outputPrice: 40, goodAt: ["code", "math", "writing"] },
};

export const detailsOf = (model: ModelInfo): ModelDetails | null => DETAILS[model.id] ?? null;
/** Preview models, whose answers are samples. */
export const isDemo = (model: Pick<ModelInfo, "id">) => model.id.startsWith("demo/");
