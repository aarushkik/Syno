// Compares "send everything" with the packer on 5 long made-up chats.
// It checks whether the needed fact is in the request. It does not test how well an AI answers.
import { writeFileSync } from "node:fs";
import { pack } from "../lib/packer";
import type { PackMessage, PackState, SavingLevel } from "../lib/packer/types";

type Sample = { name: string; topics: string[]; facts: string[]; asks: { q: string; needs: string }[] };

const SAMPLES: Sample[] = [
  { name: "Biology study", topics: ["cell walls", "enzymes", "osmosis", "genes", "food webs", "blood types", "plant hormones"],
    facts: ["My teacher Ms. Alvarez said the exam skips chapter 9.", "I keep mixing up mitosis and meiosis, so remind me: meiosis makes four cells.", "My lab partner is Jordan and our microscope is number 14."],
    asks: [{ q: "Which chapter does the exam skip?", needs: "chapter 9" }, { q: "Which microscopes do we use in the lab?", needs: "number 14" }, { q: "How many cells does meiosis make?", needs: "four cells" }, { q: "Who do I work with in science class?", needs: "Jordan" }] },
  { name: "Coding a game", topics: ["collision checks", "sprite sheets", "sound effects", "level design", "save files", "menus", "frame rate"],
    facts: ["The player's jump height is set by JUMP_POWER = 420.", "We decided enemies respawn after 45 seconds.", "The bug on level 3 came from calling loadMap() twice."],
    asks: [{ q: "What is the jump power value?", needs: "420" }, { q: "When do enemies respawn?", needs: "45 seconds" }, { q: "What caused the level 3 bug?", needs: "loadMap() twice" }, { q: "How long until defeated monsters come back?", needs: "45 seconds" }] },
  { name: "Essay writing", topics: ["topic sentences", "quotations", "transitions", "conclusions", "citations", "tone", "word choice"],
    facts: ["My thesis is that the green light stands for a past Gatsby can't get back.", "The essay has to be 1,200 words and is due March 3.", "I want to use the quote from page 180 about boats against the current."],
    asks: [{ q: "What was my thesis about the green light?", needs: "past Gatsby" }, { q: "What's the deadline?", needs: "March 3" }, { q: "Which page is the boats quote on?", needs: "page 180" }, { q: "How many words must the essay be?", needs: "1,200" }] },
  { name: "Trip planning", topics: ["packing lists", "train tickets", "museums", "weather", "restaurants", "phone plans", "walking routes"],
    facts: ["Grandma is allergic to shellfish, so no seafood places.", "Our hotel is the Marlow on Finch Street, booking code QX7731.", "The total budget is $1,850 for four people."],
    asks: [{ q: "What's the hotel booking code?", needs: "QX7731" }, { q: "What is our budget?", needs: "$1,850" }, { q: "What allergies does Grandma have?", needs: "shellfish" }, { q: "How much money can we spend?", needs: "$1,850" }] },
  { name: "Math help", topics: ["slope", "factoring", "square roots", "graphs", "inequalities", "word problems", "exponents"],
    facts: ["For my class we must write answers as fractions, never decimals.", "I got question 12 wrong because I forgot to flip the inequality sign.", "The retake test is in room 208 after lunch."],
    asks: [{ q: "Where is the retake test?", needs: "room 208" }, { q: "Why did I get question 12 wrong?", needs: "flip the inequality" }, { q: "Should answers be fractions or decimals?", needs: "as fractions" }, { q: "What mistake did I make before?", needs: "flip the inequality" }] },
];

const OPENERS = ["Let's look at", "A good way to think about", "Many people get stuck on", "The main idea behind", "Here is another example of", "It helps to practice"];
const DETAILS = ["take it one step at a time and check each part", "compare it with something you already know", "write down what you know before you begin", "watch out for the small details that change the result", "try explaining it out loud in your own words", "go back to an easier case when you feel lost", "ask what would happen if one part changed"];

/** A long chat with the facts planted in the first third, far from the end. */
function makeChat({ topics, facts }: Sample): PackMessage[] {
  const messages: PackMessage[] = [];
  for (let turn = 0; turn < 60; turn++) {
    const topic = topics[turn % topics.length]!;
    const fact = turn % 6 === 2 ? facts[(turn - 2) / 6] : undefined;
    const answer = Array.from({ length: 14 }, (_, i) =>
      `${OPENERS[(turn + i) % OPENERS.length]} ${topics[(turn + i * 2) % topics.length]}: ${DETAILS[(turn * 3 + i) % DETAILS.length]}, then ${DETAILS[(turn + i * 5 + 1) % DETAILS.length]}.`).join(" ");
    messages.push({ id: `u${turn}`, role: "user", content: `${fact ? fact + " " : ""}Can you help me with ${topic}, part ${turn + 1}?` });
    messages.push({ id: `a${turn}`, role: "assistant", content: `Part ${turn + 1}. ${answer}` });
  }
  return messages;
}

const n = (x: number) => Math.round(x).toLocaleString("en-US");
const lines = [
  "# Send everything, compared with the packer", "",
  "Made by `npm run compare`. The 5 chats are made up, with 120 messages each. Token numbers are estimates.",
  "“Found” means the needed fact was in the request. No AI was used, so this says nothing about how good an answer would be.", "",
  "| Chat | Saving level | Tokens, everything | Tokens, packer | Left out | Facts found by packer |", "| --- | --- | --- | --- | --- | --- |",
];
const misses: string[] = [];
let asked = 0;
let problems = 0;

for (const sample of SAMPLES)
  for (const level of ["light", "balanced", "max"] as SavingLevel[]) {
    let messages = makeChat(sample);
    let previous: PackState | null = null;
    let all = 0, packed = 0, found = 0;
    sample.asks.forEach(({ q, needs }, i) => {
      if (!messages.some((m) => m.content.includes(needs))) throw new Error(`Sample is broken: "${needs}" isn't in the chat.`);
      const r = pack({
        systemInstructions: "You are a helpful assistant.", projectInstructions: "", pins: [], notes: [], files: [], messages, newMessage: q,
        model: { id: "m", name: "M", contextTokens: 128_000 }, maxOutputTokens: 1_500, level, removed: [], forced: [], previous,
      });
      if (!r.ok || r.sentTokens > r.limit) problems++;
      all += r.fullTokens;
      packed += r.sentTokens;
      asked++;
      if (r.messages.some((m) => m.content.includes(needs))) found++;
      else misses.push(`- **${sample.name}**, ${level}: “${q}” needed “${needs}”.`);
      previous = r.state;
      messages = [...messages, { id: `q${i}`, role: "user", content: q }, { id: `r${i}`, role: "assistant", content: "Noted." }];
    });
    const count = sample.asks.length;
    lines.push(`| ${sample.name} | ${level} | about ${n(all / count)} | about ${n(packed / count)} | about ${Math.round((1 - packed / all) * 100)}% | ${found} of ${count} |`);
  }

lines.push("", "Token columns are averages per question. Sending everything always includes every fact.", "",
  `## Missed: ${misses.length} of ${asked}`, "", ...(misses.length ? [...misses, "", "The search matches words, not meanings, so a question that shares no words with the fact can miss it. Pinning a fact avoids this."] : ["Nothing was missed."]), "");
if (problems) lines.push(`**${problems} requests were over the limit or blocked. This is a bug.**`, "");
const report = lines.join("\n");
writeFileSync("COMPARISON.md", report);
console.log(report);
process.exitCode = problems ? 1 : 0;
