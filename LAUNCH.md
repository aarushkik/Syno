# Launch checks

Checked fresh on 2026-12-23, on the branch `launch-features`: types, 198 unit tests, 50 browser tests, and the production build all pass.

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
| 05 Auto mode, basic | Pass | `router.test.ts`, `features.spec.ts` |
| 07 Projects and files: archive, folders, versions, private, sources | Pass | `features.test.ts`, `features.spec.ts` |
| 09 Only relevant text is sent, older messages are summarized | Pass | `packer.test.ts`, `summary.test.ts`, [COMPARISON.md](COMPARISON.md) |
| 10 Token counts, and a steady start that companies can cache | Pass | `packer.test.ts`, `cost.test.ts` |
| 17 Usage page and monthly spending limit | Pass | `features.test.ts` "usage and spending limit" |
| 01 First visit, preferences, and no-AI screens | Partly | Works, but there are no accounts. See below |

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
- **Real AIs.** That is the other half, not part of this work.
- **Accounts and sign-in (part of 01).** They need an outside sign-in service and a database. Everything is saved in one browser instead.
- **Separate limits for each AI company (part of 17).** There is one overall monthly limit.
- **Search by meaning (part of 09).** It matches words only. 6 of 144 test facts were missed.
- **Real caching savings (part of 10).** The app keeps the start of requests steady and measures it, but only a real AI company can show the discount.
- **Not tested:** Safari, Firefox, real phones, screen readers, and real people.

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
