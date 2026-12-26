const IDEAS: Record<string, [string, string, string]> = {
  "Quiz me": ["Give me a hint", "Make the next one harder", "Which parts should I review?"],
  "Bug finder": ["What else could cause this?", "How can I test the fix?", "How do I stop this from happening again?"],
  Coder: ["Explain this line by line", "Write tests for it", "What could go wrong with this?"],
  "Math steps": ["Why does that step work?", "Give me a similar problem to try", "Is there a quicker way?"],
  "Both sides": ["Which argument is weakest?", "What evidence would change your mind?", "What would a critic say?"],
  "Careful research": ["Which part are you least sure about?", "What should I search for?", "Explain it more simply"],
  "Writing coach": ["What is the weakest sentence?", "Make it shorter", "How would a teacher grade this?"],
  Planner: ["What should I do first?", "Make it fit in half the time", "What could go wrong?"],
  Tutor: ["Explain it more simply", "Give me another example", "Quiz me on this"],
};
const CODE = IDEAS.Coder!;
const GENERAL: [string, string, string] = ["Explain it more simply", "Give me an example", "What am I missing?"];

/** Three ideas for the next message. Picked by rules, so they use no AI message. */
export const followUps = (skill: string | undefined, answer: string): string[] =>
  (skill && IDEAS[skill]) || (answer.includes("```") ? CODE : GENERAL);
