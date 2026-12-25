// Hand-written example answers, so the preview shows what a chat with several AIs could look like.
// None of these were written by the AIs they are shown under, and every one says so.

type Family = "chatgpt" | "claude" | "gemini";
const TOPICS: [RegExp, Record<Family, string>][] = [
  [/black holes?/i, {
    chatgpt: "A **black hole** is a place where gravity is so strong that nothing can escape, not even light.\n\nThink of a waterfall. Far away, a fish can swim against the current. Past a certain point, the water moves faster than any fish can swim. That edge is like a black hole's **event horizon**.\n\nMost form when a huge star runs out of fuel and collapses.",
    claude: "Picture gravity as a slope. Around Earth it's a gentle hill, and a rocket can climb out. Around a black hole the slope becomes a cliff so steep that even light can't climb back.\n\nTwo things people often mix up:\n\n- A black hole isn't a hole. It's a lot of matter packed into a tiny space.\n- It doesn't vacuum things up. From far away, it pulls like any object with the same mass.",
    gemini: "**In short:** a black hole is matter squeezed so tightly that light can't get out.\n\n| Part | What it is |\n| --- | --- |\n| Event horizon | The point of no return |\n| Singularity | The center, where our math stops working |\n| Accretion disk | Hot gas swirling around it |",
  }],
  [/plan .*\bweek\b|week.*\bplan/i, {
    chatgpt: "Here's a simple way to start:\n\n1. **List** everything due this week.\n2. **Pick three** things that matter most.\n3. **Block time** for those first, before anything else.\n4. **Leave gaps.** Something always takes longer.\n\nTell me your three, and I'll fit them into days.",
    claude: "Before we fill in a calendar, two questions will make the plan better:\n\n- What would make you feel good about this week by Sunday?\n- Which days are already full?\n\nA good first draft: hard work early in the week, small tasks in the middle, and one free evening you protect.",
    gemini: "| Day | Focus |\n| --- | --- |\n| Mon | Hardest task first |\n| Tue | Continue, then small tasks |\n| Wed | Catch up |\n| Thu | Second big task |\n| Fri | Finish and review |\n| Weekend | Rest, and a look at next week |\n\nSend me your deadlines and I'll adjust it.",
  }],
  [/world war (?:2|ii|two)|ww ?2/i, {
    chatgpt: "**Question 1:** Which event in September 1939 is usually seen as the start of World War 2 in Europe?\n\nA. The attack on Pearl Harbor\nB. The invasion of Poland\nC. The fall of France",
    claude: "Let's start with one, and I'll adjust to how it goes.\n\n**Question 1:** In 1939, Germany invaded a neighboring country, and Britain and France declared war two days later. Which country was it?\n\nTake a guess even if you aren't sure. A wrong guess helps you remember.",
    gemini: "**WW2 quiz, question 1 of 5**\n\nWhat was the code name for the Allied landings in Normandy on June 6, 1944?\n\n*Hint: it's also a word for a feudal ruler.*",
  }],
  [/haiku[\s\S]*photosynthesis|photosynthesis[\s\S]*haiku/i, {
    chatgpt: "Leaves drink in the light,\nturning air and rain to food.\nWe breathe what is left.",
    claude: "A leaf holds the sun\njust long enough to make lunch,\nthen gives us its breath.",
    gemini: "Sunlight, water, air:\ngreen kitchens cook without fire.\nSugar for the tree.",
  }],
  [/quiz[\s\S]*photosynthesis|photosynthesis[\s\S]*quiz/i, {
    chatgpt: "1. What three things does a plant need for photosynthesis?\n2. Which gas does it give off?\n3. What food does it make?\n\n**Answers:** sunlight, water, and carbon dioxide; oxygen; sugar",
    claude: "1. Where in the cell does photosynthesis happen?\n2. Where does the energy come from?\n3. Why do animals need plants to do this?\n\n**Answers:** in chloroplasts; from sunlight; it makes the oxygen we breathe and the food we eat",
    gemini: "1. True or false: plants take in oxygen for photosynthesis.\n2. Which part of the cell does the work?\n3. What kind of food is made?\n\n**Answers:** false, they take in carbon dioxide; the chloroplast; sugar",
  }],
  [/photosynthesis/i, {
    chatgpt: "**Photosynthesis** is how plants make their own food. They take in sunlight, water, and carbon dioxide, and turn them into sugar. Oxygen is left over, and that's what we breathe.",
    claude: "A leaf is like a tiny kitchen: sunlight is the stove, water and carbon dioxide are the ingredients, and sugar is the meal. Oxygen is what floats out of the window.\n\nIt happens in **chloroplasts**, the green parts of the cell.",
    gemini: "$$6CO_2 + 6H_2O + light \\rightarrow C_6H_{12}O_6 + 6O_2$$\n\nCarbon dioxide and water, plus light, become sugar and oxygen.",
  }],
  [/3x\s*\+\s*5\s*=\s*20/i, {
    chatgpt: "1. Subtract 5 from both sides: $$3x = 15$$\n2. Divide both sides by 3: $$x = 5$$\n\n**Answer: x = 5**",
    claude: "Undo what was done to x, in reverse order.\n\n- Something plus 5 is 20, so that something is 15: $$3x = 15$$\n- Three x's make 15, so one is 5: $$x = 5$$\n\nCheck: 3 × 5 + 5 = 20. It works.",
    gemini: "$$3x + 5 = 20$$\n\n$$3x = 15$$\n\n$$x = 5$$\n\n**x = 5**",
  }],
  [/(?:haiku|poem).*(?:snow|winter)|(?:snow|winter).*(?:haiku|poem)/i, {
    chatgpt: "Snow falls without sound,\nsoft on every sleeping roof.\nMorning wears new white.",
    claude: "The street lamp's small moon\nholds a hundred falling stars.\nNone of them make noise.",
    gemini: "White hush on the pines,\none red bird against the gray.\nEven breath is snow.",
  }],
  [/^\s*(?:hi|hello|hey|yo|sup)\b[\s!.?]*$/i, {
    chatgpt: "Hi! What can I help you with?",
    claude: "Hello! What's on your mind today?",
    gemini: "Hi there! Ask me anything, or tell me what you're working on.",
  }],
];

type Said = { role: string; content: string };
/** Answers to the suggested next messages. They only make sense if the earlier chat is known. */
const FOLLOW_UPS: [topic: RegExp, next: RegExp, answer: string | ((before: string) => string)][] = [
  [/black holes?/i, /more simply/i, "A black hole is a spot in space that pulls so hard that nothing gets back out. Not even light, which is why it looks black."],
  [/black holes?/i, /example/i, "Imagine squeezing the whole Earth down to the size of a marble. It would weigh the same, but gravity right next to it would be so strong that light couldn't leave. That marble would be a black hole."],
  [/black holes?/i, /quiz me/i, "**Question 1:** What is the edge of a black hole called, the point where nothing can turn back?\n\nA. The singularity\nB. The event horizon\nC. The accretion disk"],
  [/\bweek\b/i, /first/i, "Write down everything due this week. It takes five minutes, and you can't choose what matters until you see it all."],
  [/\bweek\b/i, /half the time/i, "The short version of your week:\n\n1. Pick **one** big task, not three.\n2. Do it on the first two free days.\n3. Put every small task into one block on Thursday."],
  [/\bweek\b/i, /go wrong/i, "Two things usually break a week plan:\n\n- **Too much on one day.** Leave a free hour each day.\n- **A surprise deadline.** Keep one evening empty to catch up."],
  [/world war|ww ?2/i, /hint/i, (before) => (/code name/i.test(before) ? "It means someone who rules over other lords." : "Its capital city is Warsaw.")],
  [/world war|ww ?2/i, /harder/i, "**Harder question:** Which 1941 agreement let the United States send supplies to the Allies before it joined the war?"],
  [/world war|ww ?2/i, /review/i, "Review these three first:\n\n1. How the war began in 1939\n2. The turning points: Midway, Stalingrad, and D-Day\n3. How it ended in Europe and in the Pacific"],
];

const familyOf = (name: string): Family => (/claude/i.test(name) ? "claude" : /gemini/i.test(name) ? "gemini" : "chatgpt");

function followUp(question: string, earlier: Said[]): string | undefined {
  // The most recent question about a known topic is what "it" means.
  const topic = earlier.findLast((m) => m.role === "user" && FOLLOW_UPS.some(([about]) => about.test(m.content)))?.content;
  const answer = topic && FOLLOW_UPS.find(([about, next]) => about.test(topic) && next.test(question))?.[2];
  return typeof answer === "function" ? answer(earlier.findLast((m) => m.role === "assistant")?.content ?? "") : answer;
}

/** The answer the preview shows for a question, given what was said before it. */
export function sampleAnswer(name: string, question: string, earlier: Said[] = []): string {
  const found = TOPICS.find(([about]) => about.test(question))?.[1][familyOf(name)] ?? followUp(question, earlier);
  if (!found) return `This is a **demo answer**, not a real one. When ${name} is connected, its reply to your question will show up here.${earlier.some((m) => !m.content.startsWith("Background for my next message.")) ? ` Earlier messages from this chat were sent along, so ${name} would know what you're talking about.` : ""}`;
  // Lines of a poem need two spaces at the end to stay separate.
  return `${found.replace(/([^\n|])\n(?=[^\n|\d-])/g, "$1  \n")}\n\n*This is a demo answer, written as an example. ${name} didn't write it.*`;
}
