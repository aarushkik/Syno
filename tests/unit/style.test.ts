import { describe, expect, it } from "vitest";
import { learnStyle, wantsStyle } from "@/lib/style";
import { setup, textOf } from "./helpers";

const CASUAL = `hey Maya!! so i finally finished the poster and it's honestly pretty good lol. i'm gonna bring it tomorrow, don't worry about the tape. also can you grab markers? we're totally gonna win this thing!

hey! quick update, the glue didn't dry so i'm gonna redo the corner tonight. it's fine tho, it won't take long. honestly the colors look great. see ya at lunch!`;
const FORMAL = `Dear Ms. Alvarez,

I am writing to request an extension on the history essay, which is currently due on Friday. Because of the regional science competition, I will be travelling from Wednesday until Saturday; consequently, I would be unable to complete the final revisions with the care that they deserve.

I have already finished the first draft, and I would be glad to share it with you in advance. Thank you very much for considering this request, and please let me know whether Monday would be acceptable.

Sincerely,
Raaghav`;

describe("learning a writing style, on this device", () => {
  const casual = learnStyle(CASUAL)!, formal = learnStyle(FORMAL)!;
  it("tells casual and formal writing apart", () => {
    expect(casual.rules).toMatch(/contractions/i);
    expect(casual.rules).toMatch(/lowercase/i);
    expect(casual.rules).toMatch(/exclamation/i);
    expect(casual.rules).toMatch(/gonna/);
    expect(formal.rules).toMatch(/no contractions|avoids? contractions|without contractions/i);
    expect(formal.rules).toMatch(/long sentences/i);
    expect(formal.rules).not.toMatch(/lowercase|exclamation/i);
  });
  it("notices greetings and endings", () => {
    expect(formal.rules).toContain("Dear");
    expect(formal.rules).toContain("Sincerely");
    expect(casual.rules).toMatch(/hey/i);
  });
  it("keeps an example of the real writing, and stays small enough to send every time", () => {
    for (const s of [casual, formal]) {
      expect(s.rules.length / 4).toBeLessThan(260);
      expect(s.example.length).toBeGreaterThan(20);
    }
    expect(CASUAL).toContain(casual.example.split("\n")[0]);
  });
  it("needs enough writing to learn from", () => {
    expect(learnStyle("too short")).toBeNull();
    expect(learnStyle("")).toBeNull();
  });
  it("is quick on a long sample", () => {
    const start = performance.now();
    learnStyle(FORMAL.repeat(400));
    learnStyle("a".repeat(400_000) + " word".repeat(100));
    expect(performance.now() - start).toBeLessThan(500);
  });
});

it.each([
  ["Write an email to my coach about Thursday", true], ["reply to this message: are you coming?", true], ["Rewrite this in my style", true], ["draft a caption for my photo", true],
  ["Write a function that adds numbers", false], ["Explain gravity", false], ["hi", false], ["Solve 2x = 4", false],
])("%s -> uses the style: %s", (text, yes) => expect(wantsStyle(text, "auto")).toBe(yes));

describe("using the style", () => {
  it("is sent only when drafting, can be turned off for a chat, and never without a style", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "Write an email to my coach");
    expect(textOf(requests[0])).not.toContain("how I write");
    const learned = learnStyle(CASUAL)!;
    await ws.updateSettings({ style: { sample: CASUAL, ...learned } });
    await ws.send(chat.id, "Write an email to my coach");
    expect(textOf(requests[1])).toContain("how I write");
    expect(textOf(requests[1])).toContain(learned.example);
    await ws.send(chat.id, "Explain gravity");
    expect(requests[2]!.messages.some((m) => m.content.startsWith("This is how I write"))).toBe(false);
    await ws.setStyle(chat.id, "off");
    await ws.send(chat.id, "Write an email to my coach again");
    expect(requests[3]!.messages.some((m) => m.content.startsWith("This is how I write"))).toBe(false);
    await ws.setStyle(chat.id, "on");
    await ws.send(chat.id, "Explain gravity again");
    expect(requests[4]!.messages.some((m) => m.content.startsWith("This is how I write"))).toBe(true);
  });
});
