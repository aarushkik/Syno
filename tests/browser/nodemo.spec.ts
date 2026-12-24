import { expect, test } from "@playwright/test";
import { answers, menu, startEmptyChat, watchRequests } from "./helpers";

// This server runs with SYNTAVI_DEMO=off.
test("with the demo off: no fake answers, and notes, handoff, and paste back still work", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await expect(page.getByText(/demo/i)).toHaveCount(0);
  await expect(page.getByText("No AI connected")).toBeVisible();
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Notes only");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("New decision").fill("Use blue");
  await page.getByRole("button", { name: "Add decision" }).click();
  await expect(page.getByLabel("Decisions, number 1")).toHaveValue("Use blue");
  await page.getByRole("button", { name: "New chat in this project" }).click();
  await expect(page.getByText("No AI is connected here").first()).toBeVisible();
  await page.getByLabel("Message", { exact: true }).fill("Which color?");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  await page.getByLabel("Message", { exact: true }).press("Enter");
  await menu(page, /^Chat options for/, /^Hand off to another AI/);
  await expect(page.getByLabel("Preview")).toHaveValue(/- Use blue[\s\S]*Which color\?$/);
  await page.getByRole("button", { name: "Close" }).last().click();
  await menu(page, /^Chat options for/, /^Paste answer back/);
  await page.getByLabel("Which AI").fill("Gemini");
  await page.getByLabel("Its answer").fill("Blue.");
  await page.getByRole("button", { name: "Save answer" }).click();
  await expect(answers(page)).toContainText("Gemini");
  expect(requests).toHaveLength(0);
});

test("the server refuses to answer when the demo is off", async ({ page, request }) => {
  await startEmptyChat(page);
  expect(await (await request.get("/api/models")).json()).toEqual([]);
  expect(await (await request.get("/api/status")).json()).toEqual({ connected: false, messagesLeft: null, dailyLimit: null });
  const res = await request.post("/api/chat", { data: { chatId: "c", requestId: "r", modelId: "demo/quick", messages: [{ role: "user", content: "x" }], maxOutputTokens: 5 } });
  expect(JSON.parse(await res.text())).toMatchObject({ type: "error", code: "not_connected" });
});
