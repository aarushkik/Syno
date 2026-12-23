# Launch checks

**Every check on this list passes for the website half, with the demo AI.** Checked fresh on 2026-12-23: types, 135 unit tests, 40 browser tests (twice in a row), and the production build.

This isn't the whole launch yet. Three things are still open:
- Real AIs aren't connected. That is the other half (see [FRIEND.md](FRIEND.md)).
- Nobody but a computer has tried it. Do the [10-minute checklist](#10-minute-checklist-for-a-person) first.
- The code on GitHub's `main` is still the old README, so the README steps work only after this branch is merged and pushed.

Browser tests are in `tests/browser/`, and the others are in `tests/unit/`.

## Works
| Check | Status | Proof |
| --- | --- | --- |
| New user: project, chat, switch models, copy a handoff | Pass | `handoff.spec.ts` "a new user can…". A script did it, so a real person should too |
| Refresh, close, or stop never loses saved messages | Pass | `long.spec.ts`, `safety.spec.ts` "closing the tab…", `workspace.test.ts` "saved before the page says it ended" |
| Two tabs don't erase each other's work | Pass | `tabs.test.ts` (7 tests), `safety.spec.ts` "two real tabs" |
| Full storage shows a clear message | Pass | `safety.spec.ts` "full storage". The full disk is simulated |
| Every error explains what to do; retry never duplicates | Pass | `errors.spec.ts`, all 8 errors |
| One message is one AI request; handoff makes none | Pass | `long.spec.ts` (20 messages, 20 requests), `handoff.spec.ts` |

## Packer
| Check | Status | Proof |
| --- | --- | --- |
| Pins, goals, decisions, and open to-dos word for word | Pass | `notes.test.ts`, `packer.test.ts`, `long.spec.ts` |
| Removed and blocked items never sent; projects never mix | Pass | `workspace.test.ts` "privacy", `chat.spec.ts`, `handoff.test.ts` |
| 10 or more long sample chats, reported honestly | Pass | [COMPARISON.md](COMPARISON.md): 12 chats, with code, long pastes, logs, a file, Spanish, and Japanese |

The report itself is not perfect: **23 of 144 facts were missed.** Those questions share no useful words with the fact. When a chat had to be trimmed, about 50% to 92% of the tokens were left out. Chats that fit are sent whole, so they save nothing.

## Handoff
| Check | Status | Proof |
| --- | --- | --- |
| Short, Medium, Full, editable preview, Copy or manual copy | Pass | `handoff.spec.ts` (3 tests), `handoff.test.ts` |
| Paste answer back keeps the AI's name | Pass | `handoff.spec.ts`, `handoff.test.ts` "paste answer back" |

## Safe
| Check | Status | Proof |
| --- | --- | --- |
| Scripts never run from messages, files, file names, pasted answers | Pass | `safety.spec.ts` "script code…", `errors.spec.ts`, `handoff.spec.ts` |
| Server rejects bad or oversized input | Pass | `api.test.ts` |
| No secrets in code or history, no message text in logs | Pass | Pattern search of all history: 0 found. `logs.test.ts`, and a real server log had none |
| No serious dependency problems | Pass | `npm audit`: 0 known problems |

## Easy to use
| Check | Status | Proof |
| --- | --- | --- |
| Keyboard only, and no serious accessibility problems | Pass | `screens.spec.ts` "whole journey", `quality.spec.ts` (axe, light and dark, 0 problems). Automatic checks can't find everything |
| Nothing cut off or overlapping at 360px | Pass | `quality.spec.ts`. The test was proven by planting a layout problem, which it caught |
| 300-message chat is smooth | Pass | `quality.spec.ts`, on a computer slowed 4 times: about 25 ms per key, about 17 ms per scroll frame |
| Empty screens say what to do next | Pass | `screens.spec.ts` "every empty screen" |

## Ready to share
| Check | Status | Proof |
| --- | --- | --- |
| Title, icon, 404 page, privacy page | Pass | `quality.spec.ts` visits them. The icon is `app/icon.svg`, the privacy page is `/privacy` |
| Demo labeled, and one setting turns it off | Pass | `nodemo.spec.ts`, and tried with a real `.env.local` file |
| Export and import move a project | Pass | `safety.spec.ts` "a project moves…", `transfer.test.ts` |
| Set up from README alone, in a fresh copy | Pass | Cloned this branch to an empty folder, followed the README, and chatted. See the note about GitHub above |
| FRIEND.md has a test | Pass | `npm run test:provider` |

## Known limits
- **Token guesses are too low for some languages.** Characters divided by 4 is far off for Japanese or Chinese. With a real model, a request could be too long even though the site says it fits. The user would see the "too big" error. `lib/packer/tokens.ts` is the one place to improve this.
- **Old facts can be missed** when a question uses different words. Pinning fixes it.
- **Blocking a file** doesn't block earlier answers that quote it.
- **The same project note edited in two tabs at the same moment:** the last edit wins.
- Only tested in Chromium (the base of Chrome and Edge). Not Safari, Firefox, or a real phone.

## The 5 biggest improvements
| | Before | After |
| --- | --- | --- |
| **1. Two tabs are safe.** Tab one after tab two sends a message | ![](docs/launch/1-tab-one-after-tab-two-sent-before.png) | ![](docs/launch/1-tab-one-after-tab-two-sent-after.png) |
| **2. Handoff and Paste answer back** | ![](docs/launch/2-handoff-before.png) | ![](docs/launch/2-handoff-after.png) |
| **3. Project notes:** goals, decisions, to-dos | ![](docs/launch/3-project-page-before.png) | ![](docs/launch/3-project-page-after.png) |
| **4. Facts in long pasted text are found.** The article was left out, now its matching parts go | ![](docs/launch/4-long-article-before.png) | ![](docs/launch/4-long-article-after.png) |
| **5. Ready for visitors:** a helpful 404 page, plus the icon and privacy page | ![](docs/launch/5-wrong-address-before.png) | ![](docs/launch/5-wrong-address-after.png) |

## 10-minute checklist for a person
1. **(3 min)** Ask someone who has never seen it to start a project, chat, switch models, and copy a handoff. Say nothing. Write down where they stop.
2. **(2 min)** Paste a real handoff into a real AI app. Does it understand? Use Paste answer back.
3. **(2 min)** Open it in Safari and Firefox. Send a message, copy a handoff, refresh.
4. **(1 min)** Make the browser window narrow and use it like a phone. Does anything feel cramped? Try a real phone once the site is online.
5. **(1 min)** Turn on VoiceOver (Cmd+F5 on a Mac) and send one message. Does what it says make sense?
6. **(1 min)** Read `/privacy`. Is every sentence true, and clear to a friend?
