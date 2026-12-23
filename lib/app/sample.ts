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
