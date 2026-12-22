import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/chat/route";

const good = { chatId: "c", requestId: "r", modelId: "demo/quick", messages: [{ role: "user", content: "hi" }], maxOutputTokens: 100 };
const post = (body: string, type = "application/json") =>
  POST(new Request("http://localhost/api/chat", { method: "POST", body, headers: { "content-type": type } }));

describe("POST /api/chat checks its input", () => {
  it.each([
    ["not JSON", "{oops"],
    ["no messages", JSON.stringify({ ...good, messages: [] })],
    ["an unknown role", JSON.stringify({ ...good, messages: [{ role: "tool", content: "x" }] })],
    ["a negative output size", JSON.stringify({ ...good, maxOutputTokens: -1 })],
    ["an unexpected field", JSON.stringify({ ...good, apiKey: "x" })],
  ])("rejects %s", async (_name, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(JSON.parse(await res.text())).toMatchObject({ type: "error", code: "unknown" });
  });
  it("rejects other content types, so other websites cannot send for you", async () => {
    expect((await post(JSON.stringify(good), "text/plain")).status).toBe(415);
  });
  it("rejects huge bodies", async () => {
    const res = await post(JSON.stringify({ ...good, messages: [{ role: "user", content: "x".repeat(9_000_000) }] }));
    expect(res.status).toBe(413);
    expect(JSON.parse(await res.text())).toMatchObject({ code: "too_long" });
  });
});
