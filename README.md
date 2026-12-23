# Syntavi

Chat with different AI models in one place, and switch models mid-chat without losing your work.

This is the first version. It uses **3 demo models with made-up answers**. No real AI is connected, it costs nothing, and it runs only on your computer.

## Start it

You need two free programs: [Node.js](https://nodejs.org) 24 or newer, and [Git](https://git-scm.com). In a terminal:

```sh
git clone https://github.com/aarushkik/Syno.git
cd Syno
```

Then, in that folder:

```sh
npm install      # only the first time
npm run dev
```

Then open <http://localhost:3000>. Press Ctrl+C in the terminal to stop.

## Try these

1. Click **Try the sample project**, then **Send**.
2. Change the model under the message box and send again. A divider marks the switch.
3. Click **Pin** on a message. It turns yellow in **What gets sent**, and every model gets it word for word.
4. Open the project page and add goals, decisions, and to-dos. They go to every model word for word.
5. Click **Handoff**, choose a size, and click **Copy**. Paste it into any AI app. Then use **Paste answer back** to save its answer.
6. Click **Test errors** at the top, pick one, and send a message.

## Turn the demo AI off

Make a file named `.env.local` in this folder with this line, then stop and start the site:

```
SYNTAVI_DEMO=off
```

Notes, Handoff, and Paste answer back still work without any AI connected.

## Move a project to another browser

Open the project page and click **Export project**. In the other browser, open **Settings**, click **Import a file**, and pick the downloaded file. Importing always adds a copy. It never replaces anything.

## How it decides what to send

Short chats are sent whole. When a chat passes the limit (set by the saving level in Settings), the *packer* sends your instructions, notes, pins, and new message, then the last few messages, then older messages and file parts that share words with your question. It never uses AI to decide, and it never changes your saved chat.

It matches words, not meanings, so it can miss things. [COMPARISON.md](COMPARISON.md) has test results, including the misses. Pin anything that must not be missed.

## Check it

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Types |
| `npm test` | The packer, saving, sending, and the API |
| `npm run test:browser` | The real site in a browser (first run `npx playwright install chromium`) |
| `npm run build` | The production build |
| `npm audit` | Known problems in the packages |
| `npm run compare` | Packer against sending everything. Rewrites COMPARISON.md |

## Where things are

- `lib/contract.ts`: the agreement between the website and the AI connection
- `lib/packer/`: decides what gets sent
- `lib/providers/`: the AI connection (demo for now). See [FRIEND.md](FRIEND.md)
- `lib/storage/`: saving. Swap the browser version for another by implementing `Storage` in `types.ts`
- `lib/app/`: sending, retrying, and the other actions
- `components/`: the screens
- [LAUNCH.md](LAUNCH.md): what has been checked, and what hasn't

## Good to know

- Chats are saved in this browser only. Clearing its site data deletes them. Export a copy of anything important.
- Token numbers are estimates (characters divided by 4), so they can be well off, especially for languages other than English. Japanese or Chinese text can be several times bigger than shown.
- The demo's message count starts over when the server restarts.
