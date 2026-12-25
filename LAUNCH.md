# Launch checks

Checked fresh on 2026-12-24, on the branch `launch-features`: types, 334 unit tests, 85 browser tests, and the production build all pass. The main groups of browser tests also ran in the engines behind Safari and Firefox.

**The website half works with the demo AI. It isn't ready for the public yet**, because of what is under "Not done".

## The parts I was asked to build
Numbers are from the product requirements document. Browser tests are in `tests/browser/`, the others in `tests/unit/`.

| Part | Status | Proof |
| --- | --- | --- |
| Design: one set of colors, sizes, and spacing, light and dark | Pass | `app/globals.css`, pictures in `docs/screens/` |
| 03 Chat: new, rename, archive, delete, streaming, stop, retry | Pass | `chat`, `errors`, `features` |
| 03 Edit and regenerate without overwriting | Pass | `features.test.ts`, `features.spec.ts` |
| 03 Markdown, code, tables, math, copy, export | Pass | `features.spec.ts`, `math.test.ts` |
| 04 Model list by company, search, favorites, blocked companies | Pass | `features.spec.ts`, `features.test.ts` |
| 05 Auto mode ("Pick for me"), basic | Pass | `router.test.ts`, `features.spec.ts` |
| 06 Another AI finishes when one runs out or breaks, once, with permission | Pass | `takeover.test.ts`, `errors.spec.ts` |
| 07 Projects and files: archive, folders, versions, private, sources | Pass | `features.test.ts`, `features.spec.ts` |
| 09 Only relevant text is sent, older messages are summarized | Pass | `packer.test.ts`, `summary.test.ts`, [COMPARISON.md](COMPARISON.md) |
| 10 Token counts, and a steady start that companies can cache | Pass | `packer.test.ts`, `cost.test.ts` |
| 17 Usage page and monthly spending limit | Pass | `features.test.ts` "usage and spending limit" |
| 12 Skills, chosen automatically | Pass | `smart.test.ts`, `smart.spec.ts` |
| Split one prompt across models, and join the answers | Pass | `split.test.ts`, `split.spec.ts`, [COMPARISON.md](COMPARISON.md) |
| Bring in from Claude and ChatGPT, and the browser button | Pass | `import.test.ts`, `bring-in.spec.ts` (runs the real extension). Not tried on the real claude.ai |
| Connectors | Partly | `connectors.test.ts`, `connectors.spec.ts`. GitHub is real, for public projects. The other six are labeled samples |
| Write like me | Pass | `style.test.ts`, `style.spec.ts` |
| Saved prompts, page preview, starred chats | Pass | `prompts.test.ts`, `extras.spec.ts` |
| Compare answers, ideas, quick search, home page | Pass | `smart.spec.ts` |
| Holiday look: hat and snow, in season only | Pass | `smart.spec.ts` |
| 01 First visit, preferences, and no-AI screens | Pass | Works without an account. See "Optional later" |

## Quality
| Check | Status | Proof |
| --- | --- | --- |
| No accessibility problems found, light and dark | Pass | `quality.spec.ts` (automatic, so not everything) |
| Nothing cut off at 360, 768, 1024, and 1920 px | Pass | `layout.spec.ts` |
| No browser errors or warnings on any screen | Pass | `every-screen.ts` |
| A 300-message chat types and scrolls smoothly | Pass | `speed.spec.ts` |
| Whole journey with only the keyboard | Pass | `screens.spec.ts` |
| Two tabs, full storage, closing mid-answer | Pass | `tabs.test.ts`, `safety.spec.ts` |
| Script code never runs; server checks input; logs stay private | Pass | `safety.spec.ts`, `api.test.ts`, `logs.test.ts` |
| Chats saved by the older version still open | Pass | `notes.test.ts`, `tree.test.ts` |

## Not done
- **Real sign-ins for Google, Notion, Slack, and Linear.** Each needs an app registered with that company, and a server to keep its tokens.
- **Real AIs.** That is the other half, not part of this work.
- **Separate limits for each AI company (part of 17).** There is one overall monthly limit.
- **Search by meaning (part of 09).** It matches words only. 6 of 144 test facts were missed.
- **Real caching savings (part of 10).** The app keeps the start of requests steady and measures it, but only a real AI company can show the discount.
- **Not tested:** the real Safari and Firefox apps (only their engines), real phones, screen readers, and real people.

## Optional later
- **Accounts and sign-in (part of 01).** Not needed to launch. They would let people see the same chats on two devices, but need an outside service and a database.

## Known limits
- Token guesses are too low for languages like Japanese or Chinese, so a real model could say a request is too long.
- The summary's rules know English best.
- Prices for the demo models are invented. A paid model without a listed price is blocked while a spending limit is on.
- The spending limit covers one browser. Someone using two browsers has two limits.

## 10-minute checklist for a person
1. **(3 min)** Ask someone who has never seen it to start a project, chat, and switch models. Say nothing. Write down where they stop.
2. **(2 min)** Edit a question, regenerate an answer, and flip between versions. Is it clear what happened?
3. **(2 min)** Open it in Safari and Firefox. Send a message, open the model list, refresh.
4. **(1 min)** Set the spending limit to $0.01, pick Demo Max, and send. Is the message clear?
5. **(1 min)** Turn on VoiceOver (Cmd+F5 on a Mac) and send one message.
6. **(1 min)** Read `/privacy`. Is every sentence true?
