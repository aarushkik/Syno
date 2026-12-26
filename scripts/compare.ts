// Compares "send everything" with the packer on 12 long made-up chats.
// It checks whether the needed fact is in the request. It does not test how well an AI answers.
import { writeFileSync } from "node:fs";
import type { State } from "../lib/app/workspace";
import { pack } from "../lib/packer";
import { planSplit } from "../lib/split";
import type { Chat } from "../lib/storage/types";
import type { PackMessage, PackState, SavingLevel } from "../lib/packer/types";

type Sample = {
  /** Text used for ordinary turns. Without it, simple English study talk is generated from the topics. */
  talk?: (turn: number) => { ask: string; answer: string };
  /** Facts are hidden inside one long pasted message. */
  paste?: (facts: string[]) => string;
  /** Facts are in a project file. */
  file?: { name: string; text: (facts: string[]) => string };
  name: string; topics: string[]; facts: string[]; asks: { q: string; needs: string }[] };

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
  { name: "Code review (code)", topics: [], talk: (t) => ({ ask: `Here is file ${t}:\n\`\`\`ts\nexport function step${t}(input: number[]) {\n  let total = 0;\n  for (const value of input) total += value * ${t};\n  return total;\n}\n\`\`\`\nIs this fine?`, answer: Array.from({ length: 6 }, (_, i) => `Function \`step${t}\` adds up its input. Suggestion ${i}: rename \`total\` to \`sum${i}\`.\n\`\`\`ts\nconst sum${i} = input.reduce((a, b) => a + b * ${t + i}, 0);\n\`\`\``).join("\n") }),
    facts: ["The config is `const MAX_RETRY_COUNT = 7;` and must not change.", "We renamed getUserProfile() to loadAccount() last week.", "The database port is 5433, not the usual one."],
    asks: [{ q: "What is maxRetryCount set to?", needs: "= 7" }, { q: "What did we rename getUserProfile to?", needs: "loadAccount" }, { q: "Which port does the database use?", needs: "5433" }, { q: "What happened to the function that fetches a person's details?", needs: "loadAccount" }] },
  { name: "Long pasted article", topics: ["main ideas", "summaries", "bias", "sources", "headlines", "quotes", "evidence"],
    paste: (facts) => Array.from({ length: 70 }, (_, i) => `Paragraph ${i + 1}. The town council met again to talk about roads, parks, and the library, and several neighbors spoke for a few minutes each about traffic and noise. ${facts[(i - 20) / 15] ?? ""} The meeting then moved on to the next item on the list.`).join("\n\n"),
    facts: ["The new bridge will cost 4.2 million dollars.", "Mayor Dana Whitfield voted against the skate park.", "The library will close on Mondays from October."],
    asks: [{ q: "How much will the bridge cost?", needs: "4.2 million" }, { q: "Who voted against the skate park?", needs: "Whitfield" }, { q: "Which day will the library close?", needs: "Mondays" }, { q: "What did the politician in charge oppose?", needs: "Whitfield" }] },
  { name: "Spanish homework (Spanish)", topics: [], talk: (t) => ({ ask: `¿Me ayudas con el ejercicio ${t} de gramática?`, answer: Array.from({ length: 10 }, (_, i) => `En el ejercicio ${t}, la parte ${i} trata de los verbos y los adjetivos. Lee la frase con calma, busca el sujeto y después revisa la terminación.`).join(" ") }),
    facts: ["El examen oral es el 14 de mayo en el aula 305.", "Mi compañera Lucía prepara la presentación sobre los volcanes.", "La profesora dijo que no podemos usar diccionario."],
    asks: [{ q: "¿Cuándo es el examen oral?", needs: "14 de mayo" }, { q: "¿Quién prepara la presentación de volcanes?", needs: "Lucía" }, { q: "¿Podemos usar diccionarios?", needs: "no podemos usar" }, { q: "¿Qué día tengo la prueba hablada?", needs: "14 de mayo" }] },
  { name: "Trip to Kyoto (Japanese)", topics: [], talk: (t) => ({ ask: `${t}番目の観光地について教えてください。`, answer: Array.from({ length: 12 }, (_, i) => `ここは歴史のある場所で、春と秋に多くの人が訪れます。朝早く行くと静かに歩けます。案内${t}の${i}です。`).join("") }),
    facts: ["ホテルの予約番号は88213です。", "友達の健太は卵アレルギーがあります。", "帰りの新幹線は午後4時12分です。"],
    asks: [{ q: "ホテルの予約番号は何ですか?", needs: "88213" }, { q: "卵アレルギーがあるのは誰ですか?", needs: "健太" }, { q: "帰りの新幹線は何時ですか?", needs: "4時12分" }, { q: "宿の確認コードを教えて", needs: "88213" }] },
  { name: "Server problem (long logs)", topics: [], talk: (t) => ({ ask: t % 12 === 5 ? `Log ${t}:\n` + Array.from({ length: 200 }, (_, i) => `2026-03-01 10:${String(i % 60).padStart(2, "0")}:00 INFO worker ${t} finished job ${i}`).join("\n") : `The page is slow again, try ${t}.`, answer: Array.from({ length: 8 }, (_, i) => `Check ${t}.${i}: look at the memory graph, then restart the worker and wait for a minute.`).join(" ") }),
    facts: ["The crash only happens when the cache is over 512 MB.", "Priya has the admin password reset link.", "We agreed to restart servers at 2 am only."],
    asks: [{ q: "How big is the cache when it crashes?", needs: "512 MB" }, { q: "Who has the password reset link?", needs: "Priya" }, { q: "When did we agree to restart servers?", needs: "2 am" }, { q: "Who can help me get back into my account?", needs: "Priya" }] },
  { name: "Cooking club (project file)", topics: ["knife skills", "spices", "baking times", "soups", "salads", "leftovers", "kitchen safety"],
    file: { name: "club-notes.md", text: (facts) => Array.from({ length: 150 }, (_, i) => `## Week ${i + 1}\nWe tried a new recipe and talked about what to change next time. ${facts[(i - 30) / 40] ?? "Everyone helped to clean up."} The next meeting is at the usual place.`).join("\n\n") },
    facts: ["The oven in room B runs 20 degrees too hot.", "Omar is in charge of buying flour.", "The bake sale raised $312."],
    asks: [{ q: "What is wrong with the oven?", needs: "20 degrees" }, { q: "Who buys the flour?", needs: "Omar" }, { q: "How much did the bake sale raise?", needs: "$312" }, { q: "What did we earn from selling cakes?", needs: "$312" }] },
  { name: "Story writing (long answers)", topics: [], talk: (t) => ({ ask: `Write scene ${t}.`, answer: Array.from({ length: 25 }, (_, i) => `The wind moved over the hills while the travelers kept walking, and nobody spoke for a long time in scene ${t}, moment ${i}.`).join(" ") }),
    facts: ["The hero's name is Tamsin and she is afraid of deep water.", "The villain lives in the clock tower at Harrow Point.", "The magic lantern only works for left-handed people."],
    asks: [{ q: "What is the hero afraid of?", needs: "deep water" }, { q: "Where does the villain live?", needs: "Harrow Point" }, { q: "Who can use the lantern?", needs: "left-handed" }, { q: "What scares Tamsin?", needs: "deep water" }] },
];

const OPENERS = ["Let's look at", "A good way to think about", "Many people get stuck on", "The main idea behind", "Here is another example of", "It helps to practice"];
const DETAILS = ["take it one step at a time and check each part", "compare it with something you already know", "write down what you know before you begin", "watch out for the small details that change the result", "try explaining it out loud in your own words", "go back to an easier case when you feel lost", "ask what would happen if one part changed"];

/** A long chat with the facts planted in the first third, far from the end. */
function makeChat({ topics, facts, talk, paste, file }: Sample): PackMessage[] {
  const messages: PackMessage[] = [];
  for (let turn = 0; turn < 60; turn++) {
    const topic = topics[turn % topics.length] ?? "";
    const fact = turn % 6 === 2 && !paste && !file ? facts[(turn - 2) / 6] : undefined;
    const own = talk?.(turn);
    const answer = own?.answer ?? Array.from({ length: 14 }, (_, i) =>
      `${OPENERS[(turn + i) % OPENERS.length]} ${topics[(turn + i * 2) % topics.length]}: ${DETAILS[(turn * 3 + i) % DETAILS.length]}, then ${DETAILS[(turn + i * 5 + 1) % DETAILS.length]}.`).join(" ");
    messages.push({ id: `u${turn}`, role: "user", content: paste && turn === 4 ? `Here is the article:\n\n${paste(facts)}` : `${fact ? fact + " " : ""}${own?.ask ?? `Can you help me with ${topic}, part ${turn + 1}?`}` });
    messages.push({ id: `a${turn}`, role: "assistant", content: own ? answer : `Part ${turn + 1}. ${answer}` });
  }
  return messages;
}

const n = (x: number) => Math.round(x).toLocaleString("en-US");
const lines = [
  "# Send everything, compared with the packer", "",
  `Made by \`npm run compare\`. The ${SAMPLES.length} chats are made up, with 120 messages each. Token numbers are estimates.`,
  "“Found” means the needed fact was in the request. No AI was used, so this says nothing about how good an answer would be.", "",
  "| Chat | Saving level | Tokens, everything | Tokens, packer | Left out | Facts found by packer |", "| --- | --- | --- | --- | --- | --- |",
];
const misses: string[] = [];
let asked = 0;
let problems = 0;
/** The share of tokens left out in each run that had to be trimmed. */
const savings: number[] = [];

for (const sample of SAMPLES)
  for (const level of ["light", "balanced", "max"] as SavingLevel[]) {
    let messages = makeChat(sample);
    const files = sample.file ? [{ id: "f", name: sample.file.name, text: sample.file.text(sample.facts), blockedModels: [] }] : [];
    let previous: PackState | null = null;
    let all = 0, packed = 0, found = 0;
    sample.asks.forEach(({ q, needs }, i) => {
      if (![...messages, ...files.map((f) => ({ content: f.text }))].some((m) => m.content.includes(needs))) throw new Error(`Sample is broken: "${needs}" isn't in the chat.`);
      const r = pack({
        systemInstructions: "You are a helpful assistant.", projectInstructions: "", pins: [], notes: [], files, messages, newMessage: q,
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
    if (packed < all) savings.push(1 - packed / all);
    const count = sample.asks.length;
    lines.push(`| ${sample.name} | ${level} | about ${n(all / count)} | about ${n(packed / count)} | about ${Math.round((1 - packed / all) * 100)}% | ${found} of ${count} |`);
  }

savings.sort((a, b) => a - b);
lines.push("", `When a chat had to be trimmed, the middle result was about **${Math.round(savings[Math.floor(savings.length / 2)]! * 100)}%** fewer tokens than sending everything.`, "", "Token columns are averages per question. Sending everything always includes every fact.", "",
  `## Missed: ${misses.length} of ${asked}`, "", ...(misses.length ? [...misses, "", "The search matches words, not meanings, so a question that shares no words with the fact can miss it. Pinning a fact avoids this."] : ["Nothing was missed."]), "");
// Splitting one prompt with three tasks, inside each long chat.
const demo = ["demo/quick", "demo/thinker", "demo/tiny"].map((id, i) => ({ id, name: id, provider: `Company ${i}`, contextTokens: 128_000, free: true }));
const TASKS = "1. Explain the main idea we talked about\n2. Solve 3x + 5 = 20\n3. Write a short poem about winter";
lines.push("## Splitting one prompt with three tasks", "", "Each task goes to its own model. Compared with a normal message, which is already trimmed, to every model used and to just one.", "",
  "| Chat | Split | Normal message to all models | Normal message to one model |", "| --- | --- | --- | --- |");
for (const sample of [{ name: "New, empty chat", topics: [], facts: [], asks: [] } as Sample, ...SAMPLES.slice(0, 6)]) {
  const history = sample.topics.length || sample.talk ? makeChat(sample).map((m, order) => ({ ...m, chatId: "c", order, createdAt: 0, status: "complete" as const })) : [];
  const state = { models: demo, settings: { answerLength: "normal", level: "balanced", autoPreference: "balanced", autoPaid: false, monthlyLimit: null, style: null }, projects: [], pins: {}, notes: {}, files: {}, resting: {} } as unknown as State;
  const chat = { id: "c", projectId: null, modelId: "auto", removed: [], forced: [], packState: null, skill: "auto", style: "auto" } as unknown as Chat;
  const plan = planSplit(state, chat, TASKS, history)!;
  lines.push(`| ${sample.name} | about ${n(plan.sentTokens)} | about ${n(plan.everyModelTokens)} (${plan.models} models) | about ${n(plan.oneModelTokens)} |`);
}
lines.push("", "Splitting uses one message per task. The parts share one message's worth of room, so in a long chat a split costs about as much as one normal message, and much less than asking every model.", "");
if (problems) lines.push(`**${problems} requests were over the limit or blocked. This is a bug.**`, "");
const report = lines.join("\n");
writeFileSync("COMPARISON.md", report);
console.log(report);
process.exitCode = problems ? 1 : 0;
