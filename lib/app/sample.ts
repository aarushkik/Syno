import type { Workspace } from "./workspace";

/** The sample project from the welcome screen. Everything in it is made up for trying the app. */
export async function createSampleProject(ws: Workspace): Promise<string> {
  const project = await ws.createProject("Sample: Biology test", "Explain things for a 10th grade biology class. Use one everyday example for each idea.");
  const scope = `project:${project.id}` as const;
  await ws.addPinTo(scope, "The test is on Friday and covers chapters 4 to 6 only.");
  await ws.addNote(scope, "goal", "Understand chapters 4 to 6 well enough to explain them to a friend.");
  await ws.addNote(scope, "decision", "Study cell parts first, then photosynthesis.");
  await ws.addNote(scope, "todo", "Make flash cards for the phases of mitosis.");
  await ws.addFile(scope, "cell-notes.md", NOTES);
  const chat = await ws.createChat(project.id);
  await ws.renameChat(chat.id, "Sample chat");
  await ws.setDraft(chat.id, "What happens in the mitochondria?");
  return chat.id;
}

const NOTES = `# Cell notes (sample)

## Cell parts
- Nucleus: holds the DNA and controls the cell.
- Mitochondria: turn sugar and oxygen into energy the cell can use (ATP).
- Ribosomes: build proteins.
- Cell membrane: decides what gets in and out.

## Mitosis
One cell splits into two matching cells. The phases are prophase, metaphase, anaphase, and telophase.

## Photosynthesis
Plants use light, water, and carbon dioxide to make sugar and oxygen. It happens in the chloroplasts.
`;

export const EXAMPLE_TITLE = "Example: Science fair project";
const by = (ai: string) => `\n\n*This is an example. ${ai} didn't write it.*`;

/** One finished chat that shows the point of Syntavi: the work moves from AI to AI. Opens the same one if it's already there. */
export async function createExample(ws: Workspace): Promise<string> {
  const saved = ws.get().chats.find((c) => c.title === EXAMPLE_TITLE && !c.archived);
  if (saved) return saved.id;
  const [q1, a1, q2, a2, q3, tried, a3] = Array.from({ length: 7 }, () => crypto.randomUUID()) as [string, string, string, string, string, string, string];
  const asked = { role: "user", status: "complete" } as const;
  const answered = { role: "assistant", status: "complete" } as const;
  const chatgpt = { modelId: "demo/quick", modelName: "ChatGPT" };
  return ws.addChat(EXAMPLE_TITLE, [
    { ...asked, id: q1, parentId: null, content: "Help me plan a science fair project about plants. I have 2 weeks and $15." },
    { ...answered, id: a1, parentId: q1, modelId: "demo/thinker", modelName: "Claude", content: `**Question to test:** Does the color of light change how fast beans grow?\n\n1. **Day 1:** Plant 12 beans in cups, 3 for each color: clear, red, blue, and green.\n2. **Days 2 to 12:** Measure every plant at the same time each day.\n3. **Days 13 and 14:** Make the graph and the board.\n\nThree plants per color matters. If one dies, you still have a result.${by("Claude")}` },
    { ...asked, id: q2, parentId: a1, content: "Make my shopping list." },
    { ...answered, id: a2, parentId: q2, ...chatgpt, handover: { from: "Claude", messages: 2, pins: 1, files: 0 }, content: `For your 12 bean plants, with guessed prices:\n\n| Item | About |\n| --- | --- |\n| Bean seeds | $2 |\n| 12 clear cups | $3 |\n| Small bag of soil | $5 |\n| Red, blue, and green plastic wrap | $4 |\n| **Total** | **$14** |\n\nThat fits your $15.${by("ChatGPT")}` },
    { ...asked, id: q3, parentId: a2, content: "Now write the first lines for my board." },
    { role: "assistant", status: "incomplete", id: tried, parentId: q3, ...chatgpt, error: { code: "daily_limit", message: "Example: today's messages are used up." }, content: "Plants need light to grow, but does the color" },
    { ...answered, id: a3, parentId: q3, modelId: "demo/tiny", modelName: "Gemini", handover: { from: "ChatGPT", because: "daily_limit", messages: 4, pins: 1, files: 0 }, content: `**Does the color of light change how fast beans grow?**\n\nPlants use light to make food. I wanted to know if some colors work better than others, so I grew 12 bean plants under clear, red, blue, and green covers and measured them every day.${by("Gemini")}` },
  ], [{ text: "I have 2 weeks and $15.", messageId: q1 }]);
}
