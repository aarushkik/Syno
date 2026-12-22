import { describe, expect, it } from "vitest";
import type { ChatEvent, ChatRequest } from "@/lib/contract";
import { chatEventSchema, modelInfoSchema, statusSchema } from "@/lib/validate";
import type { Provider } from "@/lib/providers/types";

const collect = async (events: AsyncIterable<ChatEvent>) => {
  const all: ChatEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
};

/** Checks that a provider follows the contract. Makes 2 AI requests per run. */
export function describeProvider(name: string, make: () => Provider | Promise<Provider>) {
  describe(`${name} follows the contract`, () => {
    const request = (modelId: string): ChatRequest => ({
      chatId: "conformance",
      requestId: crypto.randomUUID(),
      modelId,
      messages: [{ role: "user", content: "Count from one to twenty in words." }],
      maxOutputTokens: 200,
    });
    const firstModel = async (provider: Provider) => {
      const [model] = await provider.listModels();
      if (!model) throw new Error("listModels() returned no models");
      return model.id;
    };

    it("lists at least one valid model, with no repeated ids", async () => {
      const models = await (await make()).listModels();
      expect(models.length).toBeGreaterThan(0);
      for (const model of models) modelInfoSchema.parse(model);
      expect(new Set(models.map((m) => m.id)).size).toBe(models.length);
    });

    it("returns a valid status", async () => {
      statusSchema.parse(await (await make()).getStatus());
    });

    it("streams text and ends with exactly one done", async () => {
      const provider = await make();
      const modelId = await firstModel(provider);
      const events = await collect(provider.chat(request(modelId), new AbortController().signal));
      for (const event of events) chatEventSchema.parse(event);
      expect(events.some((e) => e.type === "text")).toBe(true);
      expect(events.filter((e) => e.type !== "text")).toHaveLength(1);
      expect(events.at(-1)?.type).toBe("done");
    }, 60_000);

    it("stops soon after being cancelled", async () => {
      const provider = await make();
      const modelId = await firstModel(provider);
      const controller = new AbortController();
      let abortedAt = 0;
      try {
        for await (const event of provider.chat(request(modelId), controller.signal)) {
          if (event.type === "text" && !abortedAt) {
            abortedAt = Date.now();
            controller.abort();
          }
        }
      } catch {
        // Throwing on cancel is fine; carrying on is not.
      }
      expect(abortedAt).toBeGreaterThan(0);
      expect(Date.now() - abortedAt).toBeLessThan(2_000);
    }, 60_000);
  });
}
