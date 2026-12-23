# Send everything, compared with the packer

Made by `npm run compare`. The 12 chats are made up, with 120 messages each. Token numbers are estimates.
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
| Code review (code) | light | about 15,098 | about 15,098 | about 0% | 4 of 4 |
| Code review (code) | balanced | about 15,198 | about 6,964 | about 54% | 3 of 4 |
| Code review (code) | max | about 15,190 | about 3,467 | about 77% | 3 of 4 |
| Long pasted article | light | about 31,980 | about 13,288 | about 58% | 4 of 4 |
| Long pasted article | balanced | about 31,980 | about 6,749 | about 79% | 4 of 4 |
| Long pasted article | max | about 32,019 | about 3,197 | about 90% | 3 of 4 |
| Spanish homework (Spanish) | light | about 21,882 | about 21,882 | about 0% | 4 of 4 |
| Spanish homework (Spanish) | balanced | about 21,965 | about 7,034 | about 68% | 4 of 4 |
| Spanish homework (Spanish) | max | about 21,965 | about 3,758 | about 83% | 4 of 4 |
| Trip to Kyoto (Japanese) | light | about 9,185 | about 9,185 | about 0% | 4 of 4 |
| Trip to Kyoto (Japanese) | balanced | about 9,185 | about 9,185 | about 0% | 4 of 4 |
| Trip to Kyoto (Japanese) | max | about 9,388 | about 3,264 | about 65% | 4 of 4 |
| Server problem (long logs) | light | about 23,512 | about 23,512 | about 0% | 4 of 4 |
| Server problem (long logs) | balanced | about 23,576 | about 6,290 | about 73% | 3 of 4 |
| Server problem (long logs) | max | about 23,576 | about 3,157 | about 87% | 3 of 4 |
| Cooking club (project file) | light | about 33,996 | about 13,256 | about 61% | 3 of 4 |
| Cooking club (project file) | balanced | about 33,996 | about 6,624 | about 81% | 3 of 4 |
| Cooking club (project file) | max | about 33,996 | about 3,311 | about 90% | 3 of 4 |
| Story writing (long answers) | light | about 45,551 | about 14,127 | about 69% | 4 of 4 |
| Story writing (long answers) | balanced | about 45,551 | about 7,305 | about 84% | 4 of 4 |
| Story writing (long answers) | max | about 45,551 | about 3,515 | about 92% | 4 of 4 |

Token columns are averages per question. Sending everything always includes every fact.

## Missed: 23 of 144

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
- **Code review (code)**, balanced: “What happened to the function that fetches a person's details?” needed “loadAccount”.
- **Code review (code)**, max: “What happened to the function that fetches a person's details?” needed “loadAccount”.
- **Long pasted article**, max: “What did the politician in charge oppose?” needed “Whitfield”.
- **Server problem (long logs)**, balanced: “Who can help me get back into my account?” needed “Priya”.
- **Server problem (long logs)**, max: “Who can help me get back into my account?” needed “Priya”.
- **Cooking club (project file)**, light: “What did we earn from selling cakes?” needed “$312”.
- **Cooking club (project file)**, balanced: “What did we earn from selling cakes?” needed “$312”.
- **Cooking club (project file)**, max: “What did we earn from selling cakes?” needed “$312”.

The search matches words, not meanings, so a question that shares no words with the fact can miss it. Pinning a fact avoids this.
