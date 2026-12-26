import { describe, expect, it } from "vitest";
import { pack } from "@/lib/packer";
import { agreedPlan } from "@/lib/packer/agreed";
import type { PackInput, PackMessage } from "@/lib/packer/types";

const user = (id: string, content: string): PackMessage => ({ id, role: "user", content });
const ai = (id: string, content: string): PackMessage => ({ id, role: "assistant", content });
const PLAN = "I suggest this plan:\n\n1. **Pine boards** for the shelves\n2. Brass hooks along the top\n3. A coat of green paint last";
const FACTS = "Plants make sugar from light.\n\n- Light comes in\n- Water goes up\n- Oxygen goes out";
const OPTIONS = "Here are three options:\n\n1. A board game about rivers\n2. A quiz show with buzzers\n3. A short film";

describe("noticing a yes to an AI's plan", () => {
  it.each(["Yes, do it that way.", "yes", "Sounds good!", "Perfect, let's do that", "ok go with your plan", "I like that idea. Start with step 1."])("%s", (yes) => {
    expect(agreedPlan(yes, PLAN)).toContain("Pine boards for the shelves");
    expect(agreedPlan(yes, PLAN)).toContain("green paint");
  });
  it.each(["No, do it another way", "Don't do that", "Not that one, something else", "Why pine?", "What about steel instead?", "Okay, but can you explain step 2?"])("not a yes: %s", (other) => {
    expect(agreedPlan(other, PLAN)).toBeNull();
  });
  it("being polite about an explanation isn't agreeing to a plan", () => {
    expect(agreedPlan("Great, thanks", FACTS)).toBeNull();
    expect(agreedPlan("ok", FACTS)).toBeNull();
  });
  it("keeps only the option that was picked", () => {
    for (const pick of ["Let's go with option 2", "the second one please", "Number 2"]) {
      expect(agreedPlan(pick, OPTIONS)).toContain("quiz show with buzzers");
      expect(agreedPlan(pick, OPTIONS)).not.toMatch(/rivers|short film/);
    }
    expect(agreedPlan("the last one", OPTIONS)).toContain("short film");
  });
  it("shortens a long plan, and keeps every step's start", () => {
    const long = `I'd suggest this.\n\n${Array.from({ length: 6 }, (_, i) => `${i + 1}. Step name ${i + 1} ${"and more words about it ".repeat(20)}`).join("\n")}`;
    const kept = agreedPlan("yes do that", long)!;
    expect(kept.length).toBeLessThanOrEqual(620);
    for (let i = 1; i <= 6; i++) expect(kept).toContain(`Step name ${i}`);
  });
});

const filler = (i: number) => `Entry ${i}: ${"river stone window garden paper ".repeat(40)}`;
const long = (over: Partial<PackInput> = {}): PackInput => ({
  systemInstructions: "S", projectInstructions: "", pins: [], notes: [], files: [], newMessage: "What should we buy next?",
  messages: [user("a", "How should I fix up the closet?"), ai("plan", PLAN), user("yes", "Yes, do it that way."), ...Array.from({ length: 120 }, (_, i) => (i % 2 ? user : ai)(`m${i}`, filler(i)))],
  model: { id: "m", name: "M", contextTokens: 100_000 }, maxOutputTokens: 1000, level: "balanced", removed: [], forced: [], previous: null, ...over,
});
const sent = (over?: Partial<PackInput>) => pack(long(over)).messages.map((m) => m.content).join("\n");

describe("a plan you said yes to, in a long chat", () => {
  it.each(["light", "balanced", "max"] as const)("still reaches the next AI on the %s level", (level) => {
    const text = sent({ level, messages: [...long().messages, ...Array.from({ length: 60 }, (_, i) => (i % 2 ? user : ai)(`n${i}`, filler(i + 500)))] });
    expect(text).toContain("Brass hooks along the top");
    expect(text).toContain("Plans I said yes to");
  });
  it("is left out when either message is removed", () => {
    expect(sent({ removed: ["plan"] })).not.toContain("Brass hooks");
    expect(sent({ removed: ["yes"] })).not.toContain("Plans I said yes to");
  });
  it("is said to come from an AI, and never as a system message", () => {
    const message = pack(long()).messages.find((m) => m.content.includes("Plans I said yes to"));
    expect(message?.role).toBe("user");
    expect(message?.content).toContain("written by an AI");
  });
  it("stays within the limit", () => {
    const r = pack(long({ level: "max" }));
    expect(r.sentTokens).toBeLessThanOrEqual(r.limit);
  });
});
