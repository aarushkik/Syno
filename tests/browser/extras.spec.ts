import { expect, test } from "@playwright/test";
import { answers, menu, questions, send, sideList, startEmptyChat } from "./helpers";

test("slash prompts: pick with the keyboard, fill in the blank, and save your own", async ({ page }) => {
  await startEmptyChat(page);
  const box = page.getByLabel("Message", { exact: true });
  await box.pressSequentially("/expl");
  await expect(page.getByRole("option")).toHaveCount(1);
  await box.press("Enter");
  await expect(box).toHaveValue(/^Explain \[topic\]/);
  await page.keyboard.type("gravity");
  await expect(box).toHaveValue(/^Explain gravity to someone/);
  await send(page, "Check my lab report: [paste]");
  await questions(page).getByRole("button", { name: "Save as prompt" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Lab check");
  await page.getByRole("button", { name: "Save prompt" }).click();
  await box.fill("/lab");
  await expect(page.getByRole("option", { name: /Lab check/ })).toBeVisible();
  await box.press("Escape");
  await expect(page.getByRole("option")).toHaveCount(0);
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Delete Lab check" }).click();
  await expect(page.getByText("Lab check")).toHaveCount(0);
});

test("preview runs a page safely: no internet, and no way into Syntavi", async ({ page }) => {
  const outside: string[] = [];
  // Chrome also announces requests that it blocks, so count only the ones that really go out.
  await page.context().route("https://example.com/**", (route) => { outside.push(route.request().url()); return route.fulfill({ body: "x" }); });
  const code = `<h1 id="t">Old</h1><img src="https://example.com/x.png"><script>
    document.getElementById("t").textContent = "It runs";
    fetch("https://example.com/steal").catch(() => {});
    try { parent.document.title = "hacked"; } catch { document.body.append(" blocked"); }
  </script>`;
  const text = `Here:\n\n\`\`\`html\n${code}\n\`\`\``;
  await page.route("**/api/chat", (route) => route.fulfill({ body: `${JSON.stringify({ type: "text", text })}\n${JSON.stringify({ type: "done", modelId: "demo/quick" })}\n` }));
  await startEmptyChat(page);
  await send(page, "make a page");
  await answers(page).getByRole("button", { name: "Preview" }).click();
  const frame = page.frameLocator("iframe[title='Page preview']");
  await expect(frame.getByRole("heading")).toHaveText("It runs");
  await expect(frame.locator("body")).toContainText("blocked");
  await expect(page).not.toHaveTitle("hacked");
  await page.waitForTimeout(300);
  expect(outside).toEqual([]);
});

test("starred chats move to the top and back", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "Important topic");
  await menu(page, "Options for Important topic", /^Star/);
  await expect(sideList(page).getByRole("region", { name: "Starred" }).getByRole("link")).toHaveText(/Important topic/);
  await page.reload();
  await expect(sideList(page).getByRole("region", { name: "Starred" })).toBeVisible();
  await menu(page, "Options for Important topic", "Remove star");
  await expect(sideList(page).getByRole("region", { name: "Starred" })).toHaveCount(0);
});
