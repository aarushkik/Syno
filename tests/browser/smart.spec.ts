import { expect, test } from "@playwright/test";
import { answers, panel, questions, send, startEmptyChat, watchRequests } from "./helpers";

const skillButton = /^Skill: /;

test.describe("holiday look", () => {
  test("hat and snow in December, calm while typing, and off when turned off", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 11, 20, 12) });
    await startEmptyChat(page);
    await expect(page.getByTestId("santa-hat")).toBeVisible();
    const snow = page.getByTestId("snow");
    await expect(snow).toHaveCSS("pointer-events", "none");
    await page.clock.runFor(3_000);
    await expect(snow).toHaveAttribute("data-calm", "false");
    const drawn = () => snow.evaluate((el: HTMLCanvasElement) => el.getContext("2d")!.getImageData(0, 0, el.width, el.height).data.some((v) => v > 0));
    expect(await drawn()).toBe(true);
    await page.keyboard.type("hi");
    await page.clock.runFor(200);
    await expect(snow).toHaveAttribute("data-calm", "true");
    await page.evaluate(() => { location.hash = "/settings"; });
    await page.getByRole("switch", { name: /Holiday look/ }).uncheck();
    await expect(snow).toHaveCount(0);
    await expect(page.getByTestId("santa-hat")).toHaveCount(0);
  });
  test("nothing in July", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 6, 4, 12) });
    await startEmptyChat(page);
    await expect(page.getByTestId("snow")).toHaveCount(0);
    await expect(page.getByTestId("santa-hat")).toHaveCount(0);
  });
  test("no moving snow for people who ask for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install({ time: new Date(2026, 11, 20, 12) });
    await startEmptyChat(page);
    await page.clock.runFor(1_000);
    await expect(page.getByTestId("santa-hat")).toBeVisible();
    expect(await page.getByTestId("snow").getAttribute("data-calm")).toBeNull();
  });
});

test("a skill is noticed while typing, shown in the panel, sent once, and can be turned off", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await expect(page.getByRole("button", { name: skillButton })).toHaveAccessibleName("Skill: Auto");
  await page.getByLabel("Message", { exact: true }).fill("Quiz me on the parts of a cell");
  await expect(page.getByRole("button", { name: skillButton })).toHaveAccessibleName("Skill: Quiz me");
  await expect(panel(page).locator("[data-kind=skill]")).toContainText("Ask one question at a time");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page).getByRole("heading", { level: 2 })).toContainText("Quiz me");
  expect(requests).toHaveLength(1);
  expect(requests[0]!.messages.at(-2)!.content).toContain("Skill for this message (Quiz me)");

  // Ideas appear after the answer, and only fill the box.
  const idea = page.getByRole("group", { name: "Ideas for your next message" }).getByRole("button", { name: "Give me a hint" });
  await expect(idea).toBeInViewport({ ratio: 1 });
  await idea.click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("Give me a hint");
  await expect(page.getByLabel("Message", { exact: true })).toBeFocused();
  expect(requests).toHaveLength(1);

  await page.getByRole("button", { name: skillButton }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Off/ }).click();
  await send(page, "Quiz me again");
  expect(JSON.stringify(requests[1])).not.toContain("Skill for this message");
});

test("compare two answers side by side and continue with either", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await send(page, "hello");
  await answers(page).getByRole("button", { name: "Regenerate" }).click();
  await page.getByRole("menuitem", { name: "Answer with Demo Thinker" }).click();
  await expect(answers(page).getByRole("button", { name: "Compare answers" })).toBeEnabled();
  await answers(page).getByRole("button", { name: "Compare answers" }).click();
  const dialog = page.getByRole("dialog", { name: "Compare answers" });
  await expect(dialog.getByRole("region", { name: "Answer from Demo Quick" })).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Answer from Demo Thinker" })).toBeVisible();
  await dialog.getByRole("button", { name: "Continue with this one" }).first().click();
  await expect(answers(page).getByRole("heading", { level: 2 })).toContainText("Demo Quick");
  expect(requests).toHaveLength(2);
});

test("quick search finds chats, words inside chats, and actions with only the keyboard", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "The krebs cycle is hard");
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(questions(page)).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByLabel("Search everything")).toBeFocused();
  await page.keyboard.type("invented demo answer from");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("krebs");
  await expect(page.locator("[data-entry]").first()).toContainText("krebs");
  await page.keyboard.press("Enter");
  await expect(questions(page)).toContainText("krebs");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("greeting");
  await expect(page.getByRole("region", { name: "Inside chats" }).locator("[data-entry]")).toHaveCount(1);
});

test("the home page shows recent chats and to-dos that can be checked off", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/mitochondria/);
  await page.evaluate(() => { location.hash = "/"; });
  await expect(page.getByRole("region", { name: "Pick up where you left off" }).getByRole("link")).toContainText("Sample chat");
  const todo = page.getByRole("region", { name: "Still to do" });
  await todo.getByRole("checkbox").click(); // it disappears once it is done
  await expect(todo).toHaveCount(0);
  await page.reload();
  await page.evaluate(() => { location.hash = "/"; });
  await expect(page.getByRole("region", { name: "Pick up where you left off" })).toBeVisible();
  await expect(todo).toHaveCount(0);
});

test("starting the sample never flashes the home page", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => { const h = document.querySelector("h1")?.textContent; if (h && h !== seen.at(-1)) seen.push(h); }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/mitochondria/);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).not.toContain("What are you working on?");
});
