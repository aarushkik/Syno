import { expect, test } from "@playwright/test";
import { answers, chatMenu, menu, panel, questions, send, startEmptyChat, textOf, watchRequests, sideList } from "./helpers";

test("the panel follows typing and matches what is really sent", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await send(page, "Keep this one");
  await send(page, "Drop this one");
  await panel(page).getByRole("button", { name: "Remove You: Drop this one" }).click();
  await expect(panel(page).locator("li[data-kind=message][data-sent=false]")).toContainText("You removed it.");
  await page.getByLabel("Message", { exact: true }).fill("Live typing");
  await expect(panel(page).locator("[data-kind=new]")).toContainText("Live typing");
  const shown = await panel(page).getByText(/^About [\d,]+$/).innerText();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => requests.length).toBe(3);
  expect(textOf(requests[2])).toContain("Keep this one");
  expect(textOf(requests[2])).not.toContain("Drop this one");
  const tokens = requests[2]!.messages.reduce((n, m) => n + Math.ceil(m.content.length / 4), 0);
  expect(shown).toBe(`About ${tokens.toLocaleString("en-US")}`);
});

test("projects share files and pins inside, and nothing outside", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Secret club");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("Instructions").fill("INSTRUCTION-X");
  await page.getByLabel("New pin").fill("PIN-X");
  await page.getByRole("button", { name: "Pin", exact: true }).click();
  await page.locator("main input[aria-label='Add file']").setInputFiles({ name: "club.md", mimeType: "text/markdown", buffer: Buffer.from("FILE-X") });
  await expect(page.getByText("club.md", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New chat in this project" }).click();
  await send(page, "inside");
  for (const secret of ["INSTRUCTION-X", "PIN-X", "FILE-X"]) expect(textOf(requests[0])).toContain(secret);

  await menu(page, "Options for club.md", "Block from some models");
  await page.getByLabel("Block Demo Quick").check();
  await page.getByRole("button", { name: "Done" }).click();
  await send(page, "now blocked");
  expect(textOf(requests[1])).not.toContain("FILE-X");

  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ask your first question" })).toBeVisible();
  await send(page, "outside, tell me INSTRUCTION PIN FILE");
  expect(textOf(requests[2])).not.toMatch(/-X/);
});

test("branch, rename, search, export, and delete", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "First topic");
  await send(page, "Second topic");
  await answers(page).first().getByRole("button", { name: "Branch from here" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("First topic (branch)");
  await expect(questions(page)).toHaveCount(1);
  await chatMenu(page, "Rename");
  await page.getByLabel("Chat name").fill("Side road");
  await page.getByRole("dialog").getByRole("button", { name: "Rename" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Side road");
  await page.getByLabel("Search chats").fill("second topic");
  await expect(page.getByRole("region", { name: "Search results" }).getByRole("link")).toHaveCount(1);
  await page.getByLabel("Search chats").fill("");
  const download = page.waitForEvent("download");
  await chatMenu(page, "Export as Markdown");
  expect((await download).suggestedFilename()).toBe("Side road.md");
  await chatMenu(page, "Delete");
  await page.getByRole("button", { name: "Delete chat" }).click();
  await expect(sideList(page).getByRole("link", { name: "Side road" })).toHaveCount(0);
  await expect(sideList(page).getByRole("link", { name: /First topic/ })).toHaveCount(1);
});

test("pin selected text from an answer", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "hi");
  await answers(page).locator("strong").first().dblclick();
  await answers(page).getByRole("button", { name: "Pin selected text" }).click();
  await expect(panel(page).locator("[data-kind=pin]")).toContainText(/demo|answer/);
  expect(await page.evaluate(() => CSS.highlights.get("pinned")?.size)).toBe(1);
});

test("a long chat is trimmed, but an old fact is found again from similar words", async ({ page }) => {
  const requests = watchRequests(page);
  const long = "Here is more detail about ordinary homework topics and study plans. ".repeat(80);
  await page.route("**/api/chat", (route) => route.fulfill({ body: `${JSON.stringify({ type: "text", text: long + requests.length })}\n${JSON.stringify({ type: "done", modelId: "demo/quick" })}\n` }));
  await startEmptyChat(page);
  await send(page, "My locker combination is 24-7-31.");
  await questions(page).first().getByRole("button", { name: "Pin", exact: true }).click();
  await panel(page).getByRole("button", { name: /^Unpin/ }).click();
  for (let i = 0; i < 12; i++) await send(page, `Tell me about topic ${i}`);
  await page.getByLabel("Message", { exact: true }).fill("What were the combinations for my lockers?");
  await expect(panel(page).getByText("Staying here")).toBeVisible();
  await page.screenshot({ path: "test-results/trimmed.png" });
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => requests.length).toBe(14);
  expect(textOf(requests[13])).toContain("24-7-31");
  expect(textOf(requests[13])).toMatch(/\[Note: \d+ earlier message/);
  expect(textOf(requests[13]).length / 4).toBeLessThan(12_000);
});
