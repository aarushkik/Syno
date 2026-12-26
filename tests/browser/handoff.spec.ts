import { expect, test } from "@playwright/test";
import { answers, menu, note, pickModel, questions, send, startEmptyChat, watchRequests } from "./helpers";

// Only Chrome has these permissions. Safari and Firefox allow copying after a click.
test.use({ permissions: async ({ browserName }, use) => use(browserName === "chromium" ? ["clipboard-read", "clipboard-write"] : []) });

test("a new user can start a project, chat, switch models, hand off, and paste the answer back", async ({ page, browserName }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("History essay");
  await page.getByRole("button", { name: "Create project" }).click();
  await note(page, "Goal", "Finish the essay");
  await expect(page.getByLabel("Goals, number 1")).toHaveValue("Finish the essay");
  await page.getByRole("button", { name: "New chat in this project" }).click();
  await send(page, "first question");
  await pickModel(page, "Claude");
  await send(page, "second question");
  await expect(page.getByRole("separator", { name: "Switched to Claude" })).toBeVisible();

  await page.getByLabel("Message", { exact: true }).fill("third question");
  await menu(page, /^Chat options for/, /^Hand off to another AI/);
  const preview = page.getByLabel("Preview");
  const lengths: number[] = [];
  for (const size of ["Short", "Medium", "Full"]) {
    await page.getByRole("radio", { name: new RegExp(`^${size}`) }).check();
    await expect(preview).toHaveValue(/- Finish the essay[\s\S]*third question$/);
    lengths.push((await preview.inputValue()).length);
  }
  expect(lengths[0]).toBeLessThan(lengths[2]!);
  await preview.fill("my edited text");
  await page.getByRole("radio", { name: /^Short/ }).check();
  await page.getByRole("radio", { name: /^Full/ }).check();
  await expect(preview).toHaveValue("my edited text");
  await page.getByRole("button", { name: "Copy", exact: true }).last().click();
  await expect(page.getByText("Copied. Paste it")).toBeVisible();
  // Other browsers ask the person before a page may read the clipboard, so only Chrome can check it here.
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("my edited text");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await menu(page, /^Chat options for/, /^Paste answer back/);
  await page.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Paste the answer first");
  await page.getByLabel("Which AI").fill("Grok");
  await page.getByLabel("Its answer").fill("**Bold** answer <img src=x onerror=window.hacked=1>");
  await page.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("article", { name: "Grok" })).toContainText("Bold answer");
  await expect(page.getByRole("separator", { name: "Switched to Grok" })).toBeVisible();
  await expect(questions(page)).toHaveCount(3);
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("");
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
  await page.reload();
  await expect(answers(page)).toHaveCount(3);
  expect(requests).toHaveLength(2);
});

test("when the browser blocks copying, the text is selected and the keys to press are shown", async ({ page }) => {
  await startEmptyChat(page);
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("blocked")); });
  await menu(page, /^Chat options for/, /^Hand off to another AI/);
  await page.getByRole("dialog").getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("press Ctrl+C")).toBeVisible();
  const box = page.getByLabel("Preview");
  await expect(box).toBeFocused();
  expect(await box.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart === el.value.length && el.value.length > 0)).toBe(true);
});

test("on a phone, Copy and its confirmation are in view without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startEmptyChat(page);
  await menu(page, /^Chat options for/, /^Hand off to another AI/);
  const copy = page.getByRole("dialog").getByRole("button", { name: "Copy" });
  await expect(copy).toBeInViewport({ ratio: 1 });
  await copy.click();
  await expect(page.getByText("Copied. Paste it")).toBeInViewport({ ratio: 1 });
  await expect(copy).toBeInViewport({ ratio: 1 });
});

test("after copying, one click opens the other AI, and one more brings its answer back", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "Explain black holes simply");
  await expect(answers(page)).toHaveCount(1);
  await menu(page, /^Chat options for/, /^Hand off to another AI/);
  const dialog = page.getByRole("dialog", { name: "Hand off to another AI" });
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Copy" }).click();
  for (const [name, address] of [["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/new"], ["Gemini", "https://gemini.google.com/app"]] as const) {
    const link = dialog.getByRole("link", { name: `Open ${name}` });
    // Only the address: nothing from the chat may be in it.
    await expect(link).toHaveAttribute("href", address);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noreferrer/);
  }
  // Remembers which AI was opened, without visiting the real site in a test.
  await page.context().route(/claude\.ai/, (route) => route.fulfill({ body: "stand-in page", contentType: "text/html" }));
  const [opened] = await Promise.all([page.waitForEvent("popup"), dialog.getByRole("link", { name: "Open Claude" }).click()]);
  await opened.close();
  await dialog.getByRole("button", { name: "Paste its answer back" }).click();
  await expect(page.getByLabel("Which AI")).toHaveValue("Claude");
  await expect(page.getByLabel("Its answer")).toBeFocused();
  await page.getByLabel("Its answer").fill("Gravity so strong that light stays in.");
  await page.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("article", { name: "Claude" })).toContainText("light stays in");
});
