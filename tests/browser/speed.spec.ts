import { expect, test } from "@playwright/test";

test("a 300-message chat types and scrolls smoothly on a slow computer", async ({ page }) => {
  test.setTimeout(90_000);
  const chatId = "big";
  const text = "Here is a normal answer with **bold words**, a list, and some code.\n\n- one thing\n- another thing\n\n```js\nconst x = 1;\n```\n\nIt goes on for a few more sentences so that it looks like a real one. ".repeat(3);
  const data = {
    app: "Syntavi", version: 2, projects: [], chats: [{ id: chatId, projectId: null, title: "Big chat", modelId: "demo/quick", createdAt: 1, updatedAt: 1, removed: [], forced: [] }],
    messages: Array.from({ length: 300 }, (_, i) => ({ id: `m${i}`, chatId, order: i, role: i % 2 ? "assistant" : "user", content: i % 2 ? `${i}. ${text}` : `Question ${i} about topic ${i % 17}`, createdAt: 1, status: "complete", ...(i % 2 ? { modelId: "demo/quick", modelName: "ChatGPT" } : {}) })),
  };
  await page.goto("/#/settings/data");
  await page.locator("input[aria-label='Import a file']").setInputFiles({ name: "big.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
  await page.getByRole("link", { name: "Big chat" }).click();
  await expect(page.locator("article")).toHaveCount(300);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.waitForTimeout(500);

  await page.evaluate(() => {
    const times: number[] = [];
    Object.assign(window, { times });
    document.querySelector("textarea")!.addEventListener("keydown", () => { const t = performance.now(); requestAnimationFrame(() => setTimeout(() => times.push(performance.now() - t))); }, true);
  });
  await page.getByLabel("Message", { exact: true }).pressSequentially("what did we say about topic seven", { delay: 90 });
  const typing = (await page.evaluate(() => (window as unknown as { times: number[] }).times)).sort((a, b) => a - b);
  const frames = (await page.evaluate(async () => {
    const el = document.querySelector<HTMLElement>("[aria-label=Messages]")!;
    el.scrollTop = 0;
    const gaps: number[] = [];
    let last = performance.now();
    for (let i = 0; i < 90; i++) {
      el.scrollTop += 250;
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      gaps.push(now - last);
      last = now;
    }
    return gaps;
  })).sort((a, b) => a - b);
  const at = (list: number[], share: number) => Math.round(list[Math.floor((list.length - 1) * share)]!);
  const result = `4x slowed computer. Typing: middle ${at(typing, 0.5)} ms, slowest 5% ${at(typing, 0.95)} ms. Scrolling: middle ${at(frames, 0.5)} ms, slowest 5% ${at(frames, 0.95)} ms per frame.`;
  test.info().annotations.push({ type: "speed", description: result });
  console.log(result);
  expect(at(typing, 0.5)).toBeLessThan(50);
  expect(at(typing, 0.95)).toBeLessThan(100);
  expect(at(frames, 0.95)).toBeLessThan(50);
});
