import { expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";

it("nothing a person writes shows up in the server's logs, even when the request is bad", async () => {
  const written: string[] = [];
  const spies = (["log", "error", "warn", "info", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a) => void written.push(a.join(" "))));
  const good = { chatId: "c", requestId: "r", modelId: "demo/quick", messages: [{ role: "user", content: "PRIVATE-WORDS" }], maxOutputTokens: 100 };
  for (const body of [JSON.stringify(good), JSON.stringify({ ...good, extra: "PRIVATE-WORDS" }), "PRIVATE-WORDS{", JSON.stringify({ ...good, modelId: "nope" })])
    await (await POST(new Request("http://localhost/api/chat", { method: "POST", body, headers: { "content-type": "application/json" } }))).text();
  spies.forEach((s) => s.mockRestore());
  expect(written.join("\n")).not.toContain("PRIVATE-WORDS");
}, 15_000);
