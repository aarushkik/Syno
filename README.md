# Syntavi

One chat app with many AI models connected. Switch models in the middle of a chat without losing your work, and see exactly what each model gets to read.

Right now it uses **a preview with ChatGPT, Claude, and Gemini, using sample answers**. No real AI is connected yet, none of the answers come from those companies, it costs nothing, and it runs only on your computer.

## Run it

You need two free programs: [Node.js](https://nodejs.org) 24 or newer, and [Git](https://git-scm.com).

```sh
git clone https://github.com/aarushkik/Syno.git
cd Syno
npm install
npm run dev
```

Open <http://localhost:3000>. Press Ctrl+C in the terminal to stop.

## How to use it

Type a question and press Enter. That is all you need. Everything else is in four menus:

- **+** in the message box: files, your apps, saved prompts, and chats from Claude
- **The chat's name** at the top: rename, share with another AI, or see what gets sent
- **…** under a message: pin, branch, read aloud, or see its cost
- **More** at the bottom left: connectors, your writing style, usage, and settings

## What it does

- **Chat:** streaming, stop, retry, Markdown, code, tables, math, copy, export, archive, search.
- **Versions:** edit a question or regenerate an answer, and flip between versions with the arrows. Nothing is overwritten.
- **Models:** a list grouped by company, with search and favorites. **Pick for me** chooses an AI for each message with plain rules: easy questions go to a lighter one, hard ones to a stronger one. It says which one it chose. If that one runs out or breaks, a different one finishes the answer.
- **The thread:** a line down every chat in the color of the AI that has the work. When another AI takes over, the chat says why and what it was given. "See an example" on the start page shows it.
- **Split prompts:** a prompt with several tasks is divided, each task goes to the model that suits it, and the answers are joined. You see the plan, the models, and the number of messages before sending.
- **Bring in from Claude:** paste a prompt or a copied chat, open a Claude or ChatGPT export file, or use the [browser button](extension/README.md).
- **Connectors:** add items from other apps to a chat. GitHub works for public projects. The others show labeled sample data until real sign-ins are added.
- **Write like me:** learns your writing habits from a sample, on your device, and uses them for drafts.
- **Prompts:** type / to use a saved prompt.
- **Preview:** run a web page a model wrote, safely cut off from the internet and your chats.
- **Skills:** the app notices the kind of work (finding a bug, math, studying, both sides of a debate) and sends short instructions that fit. Change or turn it off next to the model name.
- **Compare:** put two answers to the same question side by side.
- **Ideas:** three suggestions for the next message after each answer. They only fill the box.
- **Go to anything:** press Command+K or Ctrl+K to search chats, projects, and actions.
- **What gets sent:** one sentence that says what the AI will read, and the full list below it. Leave out, always send, or pin anything.
- **Projects:** a notebook that every AI reads (things to remember, goals, decisions, to-dos), plus files, shared by all the chats inside. Choose which AIs can read it. Start a chat anywhere and move it into a project later.
- **Files:** preview, folders, older versions, "always send", and "private" (never sent to any AI).
- **Usage:** messages, tokens, estimated cost, and a monthly spending limit that stops a message before it is sent.
- **Files:** attach PDF, Word, PowerPoint, and text files from the very first message. They are read in the browser. Scans and pictures aren't supported yet. "Summarize this" reads the whole file. When it is too long, evenly spread parts are sent, and the app says how much.
- **Holiday look:** a Santa hat and light snow from December 1 to January 1. Turn it off in Settings.
- **Install it:** in Chrome or Edge, choose Install in Settings. On an iPhone, once the site is online, tap Share, then Add to Home Screen. It gets its own icon and window, and still needs the internet.
- **Handoff:** copy a chat as text for any other AI app, then paste its answer back.

## How it saves tokens

Short chats are sent whole. When a chat passes the limit (the saving level in Settings, where you can also turn saving off), it sends:

1. Your instructions, notes, pins, and new message, word for word.
2. The last few messages.
3. Older messages and file parts that share words with your question.
4. A short summary of the rest, made on your device from your own sentences, plus any plan from an AI that you said yes to.

No AI is used to choose, split, join, or summarize. One message is one AI request, with two exceptions. A split prompt uses one per task, and the app says so first. And with "Pick for me", if an AI runs out or breaks, one other AI answers instead. You can turn both off in Settings. The start of each request stays the same from message to message, because many companies charge less for a repeated start. The saved chat is never changed.

It matches words, not meanings, so it can miss things. [COMPARISON.md](COMPARISON.md) has the measured savings and every miss. Pin anything that must not be missed.

## For the person connecting the real AIs

You need to:

1. Write `lib/providers/openrouter.ts` with the three functions in `lib/providers/types.ts`.
2. Return it from `getProvider()` in `lib/providers/index.ts`.
3. Put the key in `.env.local`, which git ignores.
4. Add prices for your models in `lib/models/details.ts`, so costs, "Pick for me", and the spending limit work.
5. Run `npm run test:provider`.

## Turn the demo AI off

Make a file named `.env.local` in this folder with this line, then restart:

```
SYNTAVI_DEMO=off
```

Notes, Handoff, and Paste answer back still work with no AI connected.

## Move a project to another browser

On the project page, open the **…** menu and choose **Export project**. In the other browser, open **Settings** and choose **Import a file**. Importing always adds a copy. It never replaces anything.

## Check it

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Types |
| `npm test` | Token saving, "Pick for me", handovers, costs, saving, sending, and the API |
| `npm run test:browser` | The real site in a browser (first run `npx playwright install chromium`) |
| `npm run test:other-browsers` | The same tests in the engines behind Safari and Firefox (first run `npx playwright install webkit firefox`) |
| `npm run build` | The production build |
| `npm run compare` | Token saving against sending everything. Rewrites COMPARISON.md |

## Where things are

- `lib/contract.ts`: the agreement between the website and the AI connection
- `lib/providers/`: the AI connection (demo for now)
- `lib/packer/`: decides what gets sent, and writes the summary
- `lib/router/`: "Pick for me"
- `lib/split/`: divides prompts and joins answers
- `lib/import/`: reads chats from Claude and ChatGPT
- `lib/connectors/`: one file per app. To add a real one, implement `Connector` in `types.ts`. Keep keys and tokens on a server, never in this code
- `lib/style/`: learns a writing style
- `extension/`: the browser button
- `lib/skills/`: the skills, and the words that trigger them
- `lib/models/`: prices, strengths, and cost math
- `lib/storage/`: saving. Swap the browser version by implementing `Storage` in `types.ts`
- `lib/app/`: sending, versions, import and export
- `components/`: the screens. All colors, text sizes, and corners are in `app/globals.css`

## Good to know

- There are no accounts, and none are needed. Everything is saved in this browser only, and clearing its site data deletes it.
- Token numbers are estimates: about 4 characters for one token in English, 2 in alphabets like Russian or Arabic, and 1 in Chinese, Japanese, and Korean. Each AI counts a little differently.
- Costs are estimates. Also set a limit on the AI company's own website.
- The demo's message count starts over when the server restarts.
