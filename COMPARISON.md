# Send everything, compared with the packer

Made by `npm run compare`. The 12 chats are made up, with 120 messages each. Token numbers are estimates.
“Found” means the needed fact was in the request. No AI was used, so this says nothing about how good an answer would be.

| Chat | Saving level | Tokens, everything | Tokens, packer | Left out | Facts found by packer |
| --- | --- | --- | --- | --- | --- |
| Biology study | light | about 28,965 | about 11,688 | about 60% | 4 of 4 |
| Biology study | balanced | about 29,095 | about 6,144 | about 79% | 4 of 4 |
| Biology study | max | about 29,075 | about 3,288 | about 89% | 4 of 4 |
| Coding a game | light | about 29,513 | about 12,754 | about 57% | 4 of 4 |
| Coding a game | balanced | about 29,634 | about 6,632 | about 78% | 4 of 4 |
| Coding a game | max | about 29,592 | about 3,469 | about 88% | 4 of 4 |
| Essay writing | light | about 29,257 | about 12,523 | about 57% | 4 of 4 |
| Essay writing | balanced | about 29,376 | about 6,452 | about 78% | 4 of 4 |
| Essay writing | max | about 29,335 | about 3,316 | about 89% | 4 of 4 |
| Trip planning | light | about 29,401 | about 11,865 | about 60% | 4 of 4 |
| Trip planning | balanced | about 29,536 | about 6,239 | about 79% | 4 of 4 |
| Trip planning | max | about 29,493 | about 3,316 | about 89% | 4 of 4 |
| Math help | light | about 29,076 | about 11,854 | about 59% | 4 of 4 |
| Math help | balanced | about 29,205 | about 6,290 | about 78% | 4 of 4 |
| Math help | max | about 29,185 | about 3,307 | about 89% | 4 of 4 |
| Code review (code) | light | about 15,098 | about 15,098 | about 0% | 4 of 4 |
| Code review (code) | balanced | about 15,465 | about 6,185 | about 60% | 4 of 4 |
| Code review (code) | max | about 15,505 | about 3,280 | about 79% | 4 of 4 |
| Long pasted article | light | about 32,482 | about 11,922 | about 63% | 4 of 4 |
| Long pasted article | balanced | about 32,607 | about 6,438 | about 80% | 4 of 4 |
| Long pasted article | max | about 32,594 | about 3,303 | about 90% | 3 of 4 |
| Spanish homework (Spanish) | light | about 21,882 | about 21,882 | about 0% | 4 of 4 |
| Spanish homework (Spanish) | balanced | about 22,556 | about 6,533 | about 71% | 4 of 4 |
| Spanish homework (Spanish) | max | about 22,542 | about 3,618 | about 84% | 4 of 4 |
| Trip to Kyoto (Japanese) | light | about 35,978 | about 13,072 | about 64% | 4 of 4 |
| Trip to Kyoto (Japanese) | balanced | about 36,191 | about 7,102 | about 80% | 4 of 4 |
| Trip to Kyoto (Japanese) | max | about 35,639 | about 3,519 | about 90% | 4 of 4 |
| Server problem (long logs) | light | about 23,512 | about 23,512 | about 0% | 4 of 4 |
| Server problem (long logs) | balanced | about 23,936 | about 5,760 | about 76% | 3 of 4 |
| Server problem (long logs) | max | about 24,029 | about 3,246 | about 86% | 3 of 4 |
| Cooking club (project file) | light | about 34,451 | about 11,341 | about 67% | 3 of 4 |
| Cooking club (project file) | balanced | about 34,580 | about 5,787 | about 83% | 3 of 4 |
| Cooking club (project file) | max | about 34,580 | about 3,423 | about 90% | 3 of 4 |
| Story writing (long answers) | light | about 45,798 | about 12,100 | about 74% | 4 of 4 |
| Story writing (long answers) | balanced | about 45,834 | about 6,072 | about 87% | 4 of 4 |
| Story writing (long answers) | max | about 45,860 | about 3,263 | about 93% | 4 of 4 |

When a chat had to be trimmed, the middle result was about **79%** fewer tokens than sending everything.

Token columns are averages per question. Sending everything always includes every fact.

## Missed: 6 of 144

- **Long pasted article**, max: “What did the politician in charge oppose?” needed “Whitfield”.
- **Server problem (long logs)**, balanced: “Who can help me get back into my account?” needed “Priya”.
- **Server problem (long logs)**, max: “Who can help me get back into my account?” needed “Priya”.
- **Cooking club (project file)**, light: “What did we earn from selling cakes?” needed “$312”.
- **Cooking club (project file)**, balanced: “What did we earn from selling cakes?” needed “$312”.
- **Cooking club (project file)**, max: “What did we earn from selling cakes?” needed “$312”.

The search matches words, not meanings, so a question that shares no words with the fact can miss it. Pinning a fact avoids this.

## Splitting one prompt with three tasks

Each task goes to its own model. Compared with a normal message, which is already trimmed, to every model used and to just one.

| Chat | Split | Normal message to all models | Normal message to one model |
| --- | --- | --- | --- |
| New, empty chat | about 436 | about 420 (3 models) | about 140 |
| Biology study | about 5,883 | about 12,050 (2 models) | about 6,025 |
| Coding a game | about 5,968 | about 12,302 (2 models) | about 6,151 |
| Essay writing | about 5,905 | about 12,192 (2 models) | about 6,096 |
| Trip planning | about 5,956 | about 12,260 (2 models) | about 6,130 |
| Math help | about 5,972 | about 12,100 (2 models) | about 6,050 |
| Code review (code) | about 6,261 | about 12,400 (2 models) | about 6,200 |

Splitting uses one message per task. The parts share one message's worth of room, so in a long chat a split costs about as much as one normal message, and much less than asking every model.
