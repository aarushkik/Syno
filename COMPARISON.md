# Send everything, compared with the packer

Made by `npm run compare`. The 5 chats are made up, with 120 messages each. Token numbers are estimates.
“Found” means the needed fact was in the request. No AI was used, so this says nothing about how good an answer would be.

| Chat | Saving level | Tokens, everything | Tokens, packer | Left out | Facts found by packer |
| --- | --- | --- | --- | --- | --- |
| Biology study | light | about 28,504 | about 13,592 | about 52% | 3 of 4 |
| Biology study | balanced | about 28,504 | about 6,972 | about 76% | 3 of 4 |
| Biology study | max | about 28,504 | about 3,665 | about 87% | 3 of 4 |
| Coding a game | light | about 29,035 | about 14,201 | about 51% | 3 of 4 |
| Coding a game | balanced | about 29,021 | about 6,983 | about 76% | 3 of 4 |
| Coding a game | max | about 29,014 | about 3,374 | about 88% | 3 of 4 |
| Essay writing | light | about 28,788 | about 14,439 | about 50% | 3 of 4 |
| Essay writing | balanced | about 28,774 | about 7,270 | about 75% | 3 of 4 |
| Essay writing | max | about 28,767 | about 3,227 | about 89% | 3 of 4 |
| Trip planning | light | about 28,929 | about 13,313 | about 54% | 3 of 4 |
| Trip planning | balanced | about 28,929 | about 6,594 | about 77% | 3 of 4 |
| Trip planning | max | about 28,929 | about 3,235 | about 89% | 3 of 4 |
| Math help | light | about 28,607 | about 13,757 | about 52% | 3 of 4 |
| Math help | balanced | about 28,607 | about 7,113 | about 75% | 3 of 4 |
| Math help | max | about 28,604 | about 3,676 | about 87% | 3 of 4 |

Token columns are averages per question. Sending everything always includes every fact.

## Missed: 15 of 60

- **Biology study**, light: “Who do I work with in science class?” needed “Jordan”.
- **Biology study**, balanced: “Who do I work with in science class?” needed “Jordan”.
- **Biology study**, max: “Who do I work with in science class?” needed “Jordan”.
- **Coding a game**, light: “How long until defeated monsters come back?” needed “45 seconds”.
- **Coding a game**, balanced: “How long until defeated monsters come back?” needed “45 seconds”.
- **Coding a game**, max: “How long until defeated monsters come back?” needed “45 seconds”.
- **Essay writing**, light: “What's the deadline?” needed “March 3”.
- **Essay writing**, balanced: “What's the deadline?” needed “March 3”.
- **Essay writing**, max: “What's the deadline?” needed “March 3”.
- **Trip planning**, light: “How much money can we spend?” needed “$1,850”.
- **Trip planning**, balanced: “How much money can we spend?” needed “$1,850”.
- **Trip planning**, max: “How much money can we spend?” needed “$1,850”.
- **Math help**, light: “What mistake did I make before?” needed “flip the inequality”.
- **Math help**, balanced: “What mistake did I make before?” needed “flip the inequality”.
- **Math help**, max: “What mistake did I make before?” needed “flip the inequality”.

The search matches words, not meanings, so a question that shares no words with the fact can miss it. Pinning a fact avoids this.
