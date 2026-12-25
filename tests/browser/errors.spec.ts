import { expect, test, type Page } from "@playwright/test";
import { answers, modelButton, more, questions, send, startEmptyChat, textOf, watchRequests } from "./helpers";

const failNext = async (page: Page, code: string, halfway = false) => {
  await more(page, "Test errors");
  if (halfway) await page.getByLabel("Fail halfway").check();
  await page.getByRole("button", { name: code, exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};

const cases = [
  ["daily_limit", /used all of today/, true, false],
  ["rate_limit", /about 20 seconds/, true, true],
  ["not_connected", /Connect your AI account/, false, true],
  ["too_long", /Remove something/, true, true],
  ["model_down", /isn't working right now/, true, true],
  ["refused", /different way/, false, false],
  ["network", /Check your internet/, false, true],
  ["unknown", /Something went wrong/, false, true],
] as const;

for (const [code, text, offersOther, offersRetry] of cases)
  test(`${code} explains itself and waits for a click`, async ({ page }) => {
    const requests = watchRequests(page);
    await startEmptyChat(page);
    await failNext(page, code);
    await send(page, "hello");
    const box = answers(page).getByRole("alert");
    await expect(box).toContainText(text);
    expect(await box.getByRole("button", { name: /Continue with/ }).count() > 0).toBe(offersOther);
    await expect(box.getByRole("button", { name: "Try again" })).toHaveCount(offersRetry ? 1 : 0);
    await page.waitForTimeout(300);
    expect(requests).toHaveLength(1);
  });

test("a half-finished answer is kept, and continuing with another model doesn't repeat the question", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await failNext(page, "model_down", true);
  await send(page, "my question");
  await expect(answers(page)).toContainText("Incomplete");
  await expect(answers(page)).toContainText("demo answer");
  await answers(page).getByRole("button", { name: /Continue with Claude/ }).click();
  await expect(answers(page)).toHaveCount(1);
  await expect(answers(page)).toContainText("2/2");
  await expect(answers(page).last()).toContainText("demo answer", { timeout: 15_000 });
  await expect(questions(page)).toHaveCount(1);
  expect(requests).toHaveLength(2);
  expect(textOf(requests[1]).split("my question")).toHaveLength(2);
  await expect(modelButton(page)).toHaveAccessibleName("All models, using Claude");
  // The half-finished answer is still there to read.
  await answers(page).getByRole("button", { name: "Previous version" }).click();
  await expect(answers(page)).toContainText("Incomplete");
});

test("with “Pick for me”, another AI finishes by itself, says why, and it can be turned off", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await failNext(page, "daily_limit", true);
  await send(page, "Explain black holes simply");
  await expect(answers(page)).toHaveCount(1);
  await expect(answers(page)).toContainText("2/2");
  await expect(answers(page)).toContainText("didn't write it", { timeout: 15_000 });
  await expect(page.getByRole("separator", { name: /^Switched to/ })).toContainText(/ran out of messages for today\. \w+ got your question\./);
  await expect(page.getByRole("alert").filter({ hasText: "used all" })).toHaveCount(0);
  await page.screenshot({ path: "test-results/takeover.png" });
  expect(requests).toHaveLength(2);
  expect(requests[1]!.modelId).not.toBe(requests[0]!.modelId);
  await page.goto("/#/settings/ais");
  await page.getByRole("switch", { name: /^Let another AI finish/ }).uncheck();
  await page.goto("/#/");
  await failNext(page, "model_down");
  await send(page, "Explain black holes simply");
  await expect(answers(page).getByRole("alert")).toContainText("isn't working right now");
  expect(requests).toHaveLength(3);
});

test("stop keeps the partial answer", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "Explain black holes simply", false);
  await expect(answers(page)).toContainText("black hole");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(answers(page)).toContainText("Incomplete");
  await page.reload();
  await expect(answers(page)).toContainText("Incomplete");
  await expect(answers(page)).toContainText("black hole");
});

test("losing the server shows a network error, and an unknown count", async ({ page }) => {
  await startEmptyChat(page);
  await page.route("**/api/**", (route) => route.abort());
  await send(page, "hello");
  await expect(answers(page).getByRole("alert")).toContainText("The connection dropped");
  await expect(page.getByTestId("messages-left")).toContainText("unknown");
});

test("text from an AI can't run scripts or load pictures", async ({ page }) => {
  const evil = 'Hi <img src=x onerror="window.hacked=1"><script>window.hacked=1</script> [click](javascript:window.hacked=1) ![pic](https://example.com/track.png)';
  const loaded: string[] = [];
  page.on("request", (r) => { if (r.url().includes("example.com")) loaded.push(r.url()); });
  await page.route("**/api/chat", (route) => route.fulfill({ body: `${JSON.stringify({ type: "text", text: evil })}\n${JSON.stringify({ type: "done", modelId: "demo/quick" })}\n` }));
  await startEmptyChat(page);
  await send(page, "hello");
  await expect(answers(page)).toContainText("Hi");
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
  await expect(answers(page).locator("img, script, a[href^='javascript']")).toHaveCount(0);
  expect(loaded).toEqual([]);
});
