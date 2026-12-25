import { expect, test } from "@playwright/test";
import { menu, panel, send, startEmptyChat, watchRequests } from "./helpers";

test("connect a sample app, add an item to a chat, and see it in what gets sent", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  const chat = page.url();
  await menu(page, /^Add$/, "Add from your apps");
  await page.getByRole("button", { name: "Choose apps" }).click();
  await expect(page.getByText("made-up sample items")).toBeVisible();
  await page.getByRole("button", { name: "Try a sample of Gmail" }).click();
  await expect(page.getByRole("dialog")).toContainText("nothing leaves your device");
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await expect(page.getByRole("region", { name: "Connected" })).toContainText("Gmail");
  await page.goto(chat);
  await menu(page, /^Add$/, "Add from your apps");
  await page.getByLabel("Search Gmail").fill("trip");
  await page.getByRole("button", { name: "Add Field trip form due Friday" }).click();
  await expect(page.getByRole("button", { name: "Added Field trip form due Friday" })).toBeDisabled();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(panel(page).getByText("from Gmail", { exact: true })).toBeVisible();
  await send(page, "When does the bus leave?");
  expect(JSON.stringify(requests[0])).toContain("The bus leaves at 8:15");
  await page.goto("/#/connectors");
  await page.getByRole("button", { name: "Disconnect Gmail" }).click();
  await expect(page.getByRole("button", { name: "Try a sample of Gmail" })).toBeVisible();
});

test("GitHub reads a public project, and explains problems", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.request().url().includes("/gone/") ? route.fulfill({ status: 404, body: "{}" })
    : route.fulfill({ json: { tree: [{ path: "README.md", type: "blob", size: 40 }, { path: "src/main.py", type: "blob", size: 90 }] } }));
  await page.route("https://raw.githubusercontent.com/**", (route) => route.fulfill({ body: "print('hi')" }));
  await startEmptyChat(page);
  const chat = page.url();
  await page.goto("/#/connectors");
  await page.getByRole("button", { name: "Connect GitHub" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("owner/project");
  await page.getByLabel("Public project").fill("octo/gone/");
  await page.getByLabel("Public project").fill("https://github.com/octo/demo");
  await page.getByRole("dialog").getByRole("button", { name: "Connect", exact: true }).click();
  await page.goto(chat);
  await menu(page, /^Add$/, "Add from your apps");
  await page.getByRole("button", { name: "Add src/main.py" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(panel(page).getByRole("button", { name: /^main.py/ })).toBeVisible();
});

test("the connectors page says which apps really work, and Settings shows the built-in prompts", async ({ page }) => {
  await page.goto("/#/connectors");
  await expect(page.getByRole("region", { name: "Works now" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Works now" })).toContainText("GitHub");
  // Apps without a real sign-in never offer to "Connect".
  await expect(page.getByRole("region", { name: "Coming later" }).getByRole("button", { name: /^Connect/ })).toHaveCount(0);
  await page.goto("/#/settings/prompts");
  await expect(page.getByRole("region", { name: "Prompts" })).toContainText("Study plan");
});
