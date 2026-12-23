# Launch checks

**Not ready.** Starting point, before any fixes. Every check was run fresh on 2026-12-23.

"Not tested" work counts as Fail until there is proof.

## Works
| Check | Status | Proof |
| --- | --- | --- |
| New user: project, chat, switch models, copy a handoff | Not built | There is no handoff yet |
| Refresh, close, or stop never loses saved messages | Pass | `long.spec.ts`, `errors.spec.ts` "stop keeps the partial answer" |
| Two tabs don't erase each other's work | Fail | A tab saves its whole old copy over the other tab's changes |
| Full storage shows a clear message | Fail | Message exists, never tested |
| Every error explains what to do; retry never duplicates | Pass | `errors.spec.ts`, all 8 errors |
| One message is one AI request; handoff makes none | Not built | First half passes in `long.spec.ts`. No handoff yet |

## Packer
| Check | Status | Proof |
| --- | --- | --- |
| Pins, goals, decisions, and open to-dos word for word | Not built | Pins pass. Goals, decisions, and to-dos don't exist |
| Removed and blocked items never sent; projects never mix | Pass | `workspace.test.ts` "privacy", `chat.spec.ts` |
| 10 or more long sample chats | Fail | Only 5, with no code, long pastes, or other language |

## Handoff
| Check | Status | Proof |
| --- | --- | --- |
| Short, Medium, Full, editable preview, Copy or manual copy | Not built | |
| Paste answer back keeps the AI's name | Not built | |

## Safe
| Check | Status | Proof |
| --- | --- | --- |
| Scripts never run from messages, files, file names, pasted answers | Fail | Only answers are tested |
| Server rejects bad or oversized input | Pass | `api.test.ts` |
| No secrets in code or history, no message text in logs | Fail | History scan is clean. Logs not tested |
| No serious dependency problems | Pass | `npm audit`: 0 |

## Easy to use
| Check | Status | Proof |
| --- | --- | --- |
| Keyboard only, and no serious accessibility problems | Fail | No automatic check yet |
| Nothing cut off or overlapping at 360px | Fail | Only some screens checked |
| 300-message chat is smooth | Fail | Never measured |
| Empty screens say what to do next | Fail | Never reviewed as a set |

## Ready to share
| Check | Status | Proof |
| --- | --- | --- |
| Title, icon, 404 page, privacy page | Not built | Only the title exists |
| Demo labeled, and one setting turns it off | Not built | Label exists, setting doesn't |
| Export and import move a project | Not built | Only "Export all data" exists |
| Set up from README alone, in a fresh copy | Fail | Never tried |
| FRIEND.md has a test | Pass | `npm run test:provider` |
