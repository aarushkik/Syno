import { expect, test } from "@playwright/test";
import { answers, chatMenu, menu, messageMenu, modelButton, panel, pickModel, questions, send, sideList, startEmptyChat, watchRequests } from "./helpers";

test("edit a question, flip between versions, and regenerate with another model", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await send(page, "first wording");
  await questions(page).getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit your message").fill("second wording");
  await page.getByRole("button", { name: "Send new version" }).click();
  await expect(questions(page)).toContainText("second wording");
  await expect(questions(page)).toContainText("2/2");
  await expect(answers(page).getByRole("button", { name: "Regenerate" })).toBeVisible();
  await questions(page).getByRole("button", { name: "Previous version" }).click();
  await expect(questions(page)).toContainText("first wording");
  await answers(page).getByRole("button", { name: "Regenerate" }).click();
  await page.getByRole("menuitem", { name: /^Answer with Claude/ }).click();
  await expect(answers(page).getByRole("heading", { level: 2 })).toContainText("Claude");
  await expect(answers(page)).toContainText("2/2");
  expect(requests).toHaveLength(3);
  await expect(answers(page).getByRole("button", { name: "Regenerate" })).toBeVisible();
  await page.reload();
  await expect(questions(page)).toContainText("first wording");
  await expect(answers(page)).toContainText("Claude");
});

test("Auto mode says which model it will use and why, and favorites move to the top", async ({ page }) => {
  await startEmptyChat(page);
  await modelButton(page).click();
  const picker = page.getByRole("dialog", { name: "Choose a model" });
  await expect(picker.getByRole("heading")).toHaveText(["OpenAI", "Anthropic", "Google"]);
  await picker.getByRole("button", { name: "Add Gemini to favorites" }).click();
  await expect(picker.getByRole("heading").first()).toHaveText("Favorites");
  await picker.getByLabel("Search models").fill("stronger claude");
  await expect(picker.locator("[data-option]")).toHaveCount(1);
  await picker.getByLabel("Search models").fill("");
  await picker.getByRole("button", { name: /^Auto / }).click();
  await page.getByLabel("Message", { exact: true }).fill("fix this typo");
  await expect(page.getByText(/Auto picked (?:ChatGPT|Claude|Gemini)\./)).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page).getByRole("button", { name: "Regenerate" })).toBeVisible();
  await messageMenu(answers(page), /^Details/);
  await expect(answers(page)).toContainText("This looks like a simple message");
  await expect(modelButton(page)).toHaveAccessibleName("All models, using Auto");
});

test("archive a chat and bring it back", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "Old topic");
  await chatMenu(page, "Archive");
  await expect(page.getByRole("heading", { name: "What are you working on?" })).toBeVisible();
  await expect(sideList(page).getByRole("link", { name: "Old topic" })).toBeHidden();
  await page.getByText("Archived (1)").click();
  await menu(page, "Options for Old topic", "Move out of archive");
  await expect(page.getByText(/^Archived/)).toHaveCount(0);
  await expect(sideList(page).getByRole("link", { name: "Old topic" })).toBeVisible();
});

test("a spending limit stops a paid message before it is sent, and free models keep working", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  const chat = page.url();
  await page.goto("/#/settings");
  await page.getByRole("switch", { name: /Monthly spending limit/ }).check();
  await page.getByLabel("US dollars per month").fill("0.01");
  await page.goto(chat);
  await pickModel(page, "Stronger Gemini");
  await page.getByLabel("Message", { exact: true }).fill("expensive question");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "monthly spending limit" })).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("expensive question");
  expect(requests).toHaveLength(0);
  await pickModel(page, "ChatGPT");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page)).toHaveCount(1);
  expect(requests).toHaveLength(1);
  await page.goto("/#/usage");
  await expect(page.getByRole("progressbar", { name: "Spending limit used" })).toBeVisible();
});

test("math, code, and tables are shown properly, and prices are left alone", async ({ page }) => {
  const text = "Inline \\(x^2 + 1\\) and $a_1 = b$.\n\n\\[\\frac{1}{2}\\]\n\nIt costs $5 or $10.\n\n```js\nconst a = 1; // note\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |";
  await page.route("**/api/chat", (route) => route.fulfill({ body: `${JSON.stringify({ type: "text", text })}\n${JSON.stringify({ type: "done", modelId: "demo/quick" })}\n` }));
  await startEmptyChat(page);
  await send(page, "show me");
  await expect(answers(page).locator(".katex")).toHaveCount(3);
  await expect(answers(page).locator(".katex-display")).toHaveCount(1);
  await expect(answers(page)).toContainText("It costs $5 or $10.");
  await expect(answers(page).locator(".hljs-comment")).toHaveText("// note");
  await expect(answers(page).getByRole("table")).toBeVisible();
});

test("files: new version, private, and shown as a source", async ({ page }) => {
  const requests = watchRequests(page);
  const file = (text: string) => ({ name: "plan.md", mimeType: "text/markdown", buffer: Buffer.from(text) });
  await startEmptyChat(page);
  await page.locator("main input[aria-label='Add file']").setInputFiles(file("ALPHA plan"));
  await expect(panel(page).getByRole("button", { name: /^plan.md/ })).toBeVisible();
  await send(page, "what is the plan?");
  await messageMenu(answers(page), /^Details/);
  await expect(answers(page)).toContainText("plan.md, version 1, lines 1–1");
  const chooser = page.waitForEvent("filechooser");
  await menu(page, "Options for plan.md", "Replace with a new version");
  await (await chooser).setFiles(file("BETA plan"));
  await expect(panel(page).getByText("version 2")).toBeVisible();
  await send(page, "and the plan now?");
  expect(JSON.stringify(requests[1])).toContain("BETA plan");
  expect(JSON.stringify(requests[1])).not.toContain("ALPHA plan");
  await menu(page, "Options for plan.md", /^Make private/);
  await expect(panel(page).getByText("Private")).toBeVisible();
  await send(page, "plan?");
  expect(JSON.stringify(requests[2])).not.toContain("BETA plan");
});

test("the side list and the panel can be hidden on a computer, and stay hidden", async ({ page }) => {
  await startEmptyChat(page);
  await page.getByRole("button", { name: "Hide side list" }).click();
  await panel(page).getByRole("button", { name: "Close" }).click();
  await expect(panel(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "New chat", exact: true })).toBeHidden();
  await page.reload();
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  await expect(panel(page)).toBeHidden();
  await page.getByRole("button", { name: "Show side list" }).click();
  await expect(page.getByRole("button", { name: "New chat", exact: true })).toBeVisible();
});

test("the AIs are always in view, and one click switches between them", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  const ais = page.getByRole("group", { name: "Choose an AI" });
  await expect(ais.getByRole("button", { name: "Auto", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const [name, id] of [["ChatGPT", "demo/quick"], ["Claude", "demo/thinker"], ["Gemini", "demo/tiny"]] as const) {
    await ais.getByRole("button", { name, exact: true }).click();
    await expect(ais.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    await send(page, "Explain black holes simply");
    await expect(answers(page).last().getByRole("heading", { level: 2 })).toContainText(name);
    await expect(answers(page).last()).toContainText(`${name} didn't write it`);
    await expect(answers(page).last()).toContainText("Sample");
    expect(requests.at(-1)!.modelId).toBe(id);
  }
  // A split prompt lights up the AIs it will use.
  await page.getByLabel("Message", { exact: true }).fill("Explain photosynthesis. Solve 3x + 5 = 20. Write a haiku about snow.");
  await expect(page.getByRole("group", { name: /^Your prompt is split/ }).locator("[aria-pressed=true]")).toHaveCount(3);
});
