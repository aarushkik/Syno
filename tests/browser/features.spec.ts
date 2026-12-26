import { expect, test } from "@playwright/test";
import { answers, chatMenu, menu, messageMenu, modelButton, openPanel, panel, pickModel, questions, send, sideList, startEmptyChat, textOf, watchRequests } from "./helpers";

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
  for (const company of ["OpenAI", "Anthropic", "Google"]) await expect(picker.getByRole("region", { name: company })).toBeVisible();
  await picker.getByRole("button", { name: "Add Gemini to favorites" }).click();
  await expect(picker.getByRole("heading").first()).toHaveText("Favorites");
  await picker.getByLabel("Search models").fill("stronger claude");
  await expect(picker.locator("[data-option]")).toHaveCount(1);
  await picker.getByLabel("Search models").fill("");
  await picker.getByRole("button", { name: /^Pick for me / }).click();
  await page.getByLabel("Message", { exact: true }).fill("fix this typo");
  await expect(page.getByText(/Picked for you: (?:ChatGPT|Claude|Gemini)\./)).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page).getByRole("button", { name: "Regenerate" })).toBeVisible();
  await messageMenu(answers(page), /^Details/);
  await expect(answers(page)).toContainText("This looks like a simple message");
  await expect(modelButton(page)).toHaveAccessibleName("All models, using Pick for me");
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
  await page.goto("/#/usage");
  await page.getByRole("link", { name: "Set a monthly limit" }).click();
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

test("a suggested next message works with a different AI, because the earlier chat goes along", async ({ page }) => {
  await page.goto("/");
  const ais = page.getByRole("group", { name: "Choose an AI" });
  await ais.getByRole("button", { name: "Claude", exact: true }).click();
  await send(page, "Explain black holes simply");
  await ais.getByRole("button", { name: "Gemini", exact: true }).click();
  await page.getByRole("button", { name: "Quiz me on this" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page).last()).toContainText("the edge of a black hole");
  await expect(answers(page).last().getByRole("heading", { level: 2 })).toHaveText(/Gemini\s*Sample/);
});

test("every AI's button is on the screen on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  for (const name of ["Pick for me", "ChatGPT", "Claude", "Gemini"]) await expect(page.getByRole("group", { name: "Choose an AI" }).getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
});

test("the example shows the work moving between AIs, and why, and can be continued", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await page.getByRole("button", { name: /^See an example/ }).click();
  await expect(answers(page).getByRole("heading", { level: 2 })).toHaveText([/Claude/, /ChatGPT/, /Gemini/]);
  await expect(answers(page).first().getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(page.getByRole("separator", { name: /Switched to Gemini/ })).toContainText("ChatGPT ran out of messages for today. Gemini got 4 earlier messages and 1 pin.");
  expect(requests).toHaveLength(0);
  // The try that was cut off is still there to read.
  await answers(page).last().getByRole("button", { name: "Previous version" }).click();
  await expect(answers(page).last()).toContainText("but does the color");
  await answers(page).last().getByRole("button", { name: "Next version" }).click();
  // Going on from it really sends the earlier chat to the next AI.
  await openPanel(page);
  await expect(panel(page)).toContainText("plus 1 pin and 6 earlier messages.");
  await expect(panel(page).getByRole("region", { name: "From this chat" })).toContainText("ClaudeQuestion to test: Does");
  await pickModel(page, "Claude");
  await send(page, "Which color will win?");
  await expect(page.getByRole("separator", { name: /Switched to Claude/ })).toContainText("Claude got 6 earlier messages and 1 pin.");
  expect(JSON.stringify(requests[0])).toContain("Does the color of light change how fast beans grow?");
  await page.goto("/#/");
  await page.getByRole("button", { name: /^See an example/ }).click();
  await expect(page.getByRole("link", { name: /^Example: Science/ })).toHaveCount(1);
});

test("the AIs are always in view, and one click switches between them", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  const ais = page.getByRole("group", { name: "Choose an AI" });
  await expect(ais.getByRole("button", { name: "Pick for me", exact: true })).toHaveAttribute("aria-pressed", "true");
  for (const [name, id] of [["ChatGPT", "demo/quick"], ["Claude", "demo/thinker"], ["Gemini", "demo/tiny"]] as const) {
    await ais.getByRole("button", { name, exact: true }).click();
    await expect(ais.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    await send(page, "Explain black holes simply");
    await expect(answers(page).last().getByRole("heading", { level: 2 })).toContainText(name);
    await expect(answers(page).last()).toContainText("Sample");
    expect(requests.at(-1)!.modelId).toBe(id);
  }
  // A split prompt lights up the AIs it will use.
  await page.getByLabel("Message", { exact: true }).fill("Explain photosynthesis. Solve 3x + 5 = 20. Write a haiku about snow.");
  await expect(page.getByRole("group", { name: /^Your prompt is split/ }).locator("[aria-pressed=true]")).toHaveCount(3);
});

test("a file can be attached on the start page, is shown with the message, and is read", async ({ page }) => {
  const requests = watchRequests(page);
  const file = (name: string, text: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
  await page.goto("/");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Upload a file" }).click();
  await (await chooser).setFiles([file("notes.md", "The test is on January 8."), file("wrong.txt", "not this one"), file("essay.pdf", "x")]);
  await expect(page.getByRole("alert").filter({ hasText: "essay.pdf couldn't be read" })).toBeVisible();
  const chips = page.getByRole("list", { name: "Attached files" });
  await expect(chips.getByRole("listitem")).toHaveText(["notes.md", "wrong.txt"]);
  await chips.getByRole("button", { name: "Remove wrong.txt" }).click();
  await send(page, "When is my test?");
  await expect(questions(page)).toContainText("notes.md");
  expect(textOf(requests[0])).toContain("January 8");
  expect(textOf(requests[0])).not.toContain("not this one");
  // The file went with that message, so it isn't waiting any more.
  await expect(chips).toHaveCount(0);
  await page.locator("main input[aria-label='Add file']").setInputFiles(file("long.txt", Array.from({ length: 1500 }, (_, i) => `Line ${i} about river towns and their trade in copper.`).join("\n\n")));
  await page.getByLabel("Message", { exact: true }).fill("Summarize this");
  // Once, in Safari's engine, the box was empty here. This says so if it happens again.
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("Summarize this");
  await expect(chips).toContainText(/Too long to send whole: about \d+% goes/);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => requests.length).toBe(2);
  expect(textOf(requests[1])).toContain("Line 0 ");
  expect(textOf(requests[1])).toContain("Line 1499 ");
});

test("PDF and Word files are read in the browser, and nothing is uploaded", async ({ page }) => {
  const requests = watchRequests(page);
  const loaded: string[] = [];
  const posted: string[] = [];
  page.on("request", (r) => { loaded.push(r.url()); if (r.method() !== "GET") posted.push(r.url()); });
  await page.goto("/");
  const input = page.locator("main input[aria-label='Add file']");
  const chips = page.getByRole("list", { name: "Attached files" });
  await input.setInputFiles("tests/fixtures/essay.docx");
  await expect(chips).toContainText("essay.docx");
  // The PDF reader is big, so it isn't loaded until there is a PDF.
  expect(loaded.filter((u) => /pdf/i.test(u))).toEqual([]);
  await input.setInputFiles("tests/fixtures/biology.pdf");
  await expect(chips.getByRole("listitem")).toHaveText(["essay.docx", "biology.pdf"]);
  expect(posted).toEqual([]);
  expect(loaded.every((u) => u.startsWith("blob:") || new URL(u).origin === new URL(page.url()).origin)).toBe(true);
  await send(page, "Summarize these");
  await expect.poll(() => requests.length).toBe(1);
  const sent = textOf(requests[0]);
  expect(sent).toContain("The Silk Road");
  expect(sent).toContain("[Page 1]\nBiology chapter 5");
  expect(sent).toContain("[Page 2]\nTest day");
  expect(sent).toContain("The test is on Friday, January 8.");
  await page.reload();
  await expect(questions(page)).toContainText("essay.docx, biology.pdf");
});

test("a scan, a damaged file, and an old Word file each say what is wrong", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("main input[aria-label='Add file']");
  const bad = (name: string) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from("not really a document") });
  const alert = page.getByRole("alert").filter({ hasText: /\S/ });
  await input.setInputFiles("tests/fixtures/scan.pdf");
  await expect(alert).toContainText("scan.pdf has no text in it");
  await input.setInputFiles([bad("broken.pdf"), bad("broken.docx"), bad("old.doc")]);
  await expect(alert).toContainText("broken.pdf couldn't be read");
  await expect(alert).toContainText("broken.docx couldn't be read");
  await expect(alert).toContainText("Save it as .docx");
  await expect(page.getByRole("list", { name: "Attached files" })).toHaveCount(0);
});

test("a chat can be moved into a new project and out again, and a new chat there says what is shared", async ({ page }) => {
  await page.goto("/");
  await page.locator("main input[aria-label='Add file']").setInputFiles({ name: "plan.md", mimeType: "text/markdown", buffer: Buffer.from("Water the beans.") });
  await send(page, "Help with my beans");
  await expect(questions(page)).toContainText("plan.md");
  await chatMenu(page, "Move to a project");
  const dialog = page.getByRole("dialog", { name: "Move to a project" });
  await dialog.getByLabel("New project name").fill("Science");
  await dialog.getByRole("button", { name: "Create and move" }).click();
  const project = sideList(page).getByRole("region", { name: "Science" });
  await expect(project.getByRole("link", { name: "Help with my beans" })).toBeVisible();
  await expect(questions(page)).toContainText("plan.md");
  await project.getByRole("button", { name: "New chat in Science" }).click();
  await expect(page.getByText("Already shared from this project: 1 file.")).toBeVisible();
  // Out again, from the side list.
  await project.getByRole("link", { name: "Help with my beans" }).hover();
  await menu(page, "Options for Help with my beans", "Move to a project");
  await expect(dialog.getByRole("button", { name: /^Science/ })).toBeDisabled();
  await dialog.getByRole("button", { name: "Take it out of the project" }).click();
  await expect(project.getByRole("link", { name: "Help with my beans" })).toHaveCount(0);
  await expect(sideList(page).getByRole("link", { name: "Help with my beans" })).toBeVisible();
});

test("after scrolling up, one button goes back to the newest message", async ({ page }) => {
  await page.goto("/");
  for (const [i, text] of ["Explain black holes simply", "Quiz me on black holes", "Explain black holes again"].entries()) {
    await send(page, text);
    await expect(answers(page)).toHaveCount(i + 1);
    await expect(answers(page).last().getByRole("button", { name: "More actions" })).toBeVisible();
  }
  const messages = page.getByRole("region", { name: "Messages" });
  const newest = page.getByRole("button", { name: "Go to the newest message" });
  const fromEnd = () => messages.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  await expect(newest).toBeHidden();
  await messages.evaluate((el) => { el.scrollTop = 0; });
  await expect(newest).toBeVisible();
  await newest.press("Enter");
  await expect.poll(fromEnd).toBeLessThan(5);
  await expect(newest).toBeHidden();
  await expect(messages).toBeFocused();
});

test("Settings is always in view in the side list", async ({ page }) => {
  await page.goto("/");
  await sideList(page).getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(sideList(page).getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
});

test("token saving can be turned off, says what that means, and stays off", async ({ page }) => {
  await page.goto("/#/settings/saving");
  const levels = page.getByRole("group", { name: "Saving level" }).or(page.getByRole("radiogroup", { name: "Saving level" }));
  await levels.getByText("Off", { exact: true }).click();
  await expect(page.getByText(/whole chat.*cost more/)).toBeVisible();
  // Saving takes a few milliseconds, and a person can't reload that fast.
  await page.waitForTimeout(250);
  await page.reload();
  await expect(page.getByText(/whole chat.*cost more/)).toBeVisible();
  await startEmptyChat(page);
  await page.getByLabel("Message", { exact: true }).fill("hello");
  // The limit is now what the model can hold, not a saving level's.
  await expect.poll(async () => Number(/of ([\d,]+) tokens/.exec(await panel(page).innerText())?.[1]?.replaceAll(",", ""))).toBeGreaterThan(24_000);
});

test("the site can be installed as an app, with its own name, window, and icons", async ({ page, request, baseURL }) => {
  await page.goto("/");
  const address = await page.locator("link[rel=manifest]").getAttribute("href");
  const manifest = await (await request.get(address!)).json();
  expect(manifest).toMatchObject({ short_name: "Syntavi", start_url: "/", display: "standalone" });
  const sizes: string[] = [];
  for (const icon of manifest.icons as { src: string; sizes: string; type: string; purpose?: string }[]) {
    const file = await request.get(icon.src);
    expect(file.status(), icon.src).toBe(200);
    expect(file.headers()["content-type"]).toContain(icon.type);
    if (icon.type !== "image/png") continue;
    // The real size of the picture, read from the file itself.
    const bytes = await file.body();
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes);
    sizes.push(`${icon.sizes} ${icon.purpose ?? "any"}`);
  }
  expect(sizes.sort()).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  const apple = await page.locator("link[rel=apple-touch-icon]").getAttribute("href");
  expect((await request.get(new URL(apple!, baseURL).href)).status()).toBe(200);
});

test("Chrome agrees that the site can be installed", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chrome can be asked this.");
  await page.goto("/");
  const chrome = await page.context().newCDPSession(page);
  const { errors, url } = await chrome.send("Page.getAppManifest");
  expect(url).toContain("manifest");
  expect(errors).toEqual([]);
  const { installabilityErrors } = await chrome.send("Page.getInstallabilityErrors");
  // Tests run in a private window, which can't install anything. Nothing else may be wrong.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
});

test("Settings offers to install the app only when the browser can, and only once", async ({ page }) => {
  await page.goto("/#/settings");
  const button = page.getByRole("button", { name: "Install", exact: true });
  await expect(page.getByText("Holiday look")).toBeVisible();
  await expect(button).toHaveCount(0);
  // Stands in for the browser's own offer, which never comes in a test window.
  await page.evaluate(() => window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: () => { document.title = "asked"; return Promise.resolve(); } })));
  await button.click();
  await expect(page).toHaveTitle("asked");
  await expect(button).toHaveCount(0);
});

test("what was typed and attached on the start page is still there after a look at Settings", async ({ page }) => {
  const box = page.getByLabel("Message", { exact: true });
  const chips = page.getByRole("list", { name: "Attached files" });
  await page.goto("/#/");
  await box.fill("When is my test?");
  await page.locator("main input[aria-label='Add file']").setInputFiles({ name: "notes.md", mimeType: "text/plain", buffer: Buffer.from("The test is on January 8.") });
  await expect(chips).toContainText("notes.md");
  await page.goto("/#/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await page.goto("/#/");
  await expect(box).toHaveValue("When is my test?");
  await expect(chips).toContainText("notes.md");
  // A reload keeps the text.
  await page.reload();
  await expect(box).toHaveValue("When is my test?");
  // Once it is sent, the start page is empty again.
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(questions(page)).toContainText("When is my test?");
  await page.goto("/#/");
  await expect(page.locator("main h1")).toHaveText("What are you working on?");
  await expect(box).toHaveValue("");
});

test("a copied file can be pasted into the message box, and copied text stays text", async ({ page }) => {
  await page.goto("/#/");
  const box = page.getByLabel("Message", { exact: true });
  const chips = page.getByRole("list", { name: "Attached files" });
  /** Pastes, and says whether the page took over from the browser. */
  const paste = (name: string, size: number, text: string) => box.evaluate((el, [name, size, text]) => {
    const data = new DataTransfer();
    data.items.add(new File(["a".repeat(size)], name));
    if (text) data.setData("text/plain", text);
    // Firefox empties the clipboard of a paste that a script made, so it is put on the event by hand.
    return !el.dispatchEvent(Object.defineProperty(new Event("paste", { bubbles: true, cancelable: true }), "clipboardData", { value: data }));
  }, [name, size, text] as const);
  // A Mac adds the file's name as text.
  expect(await paste("notes.md", 20, "notes.md")).toBe(true);
  await expect(chips.getByRole("listitem")).toHaveText(["notes.md"]);
  // Word and Excel add a picture of the text.
  expect(await paste("image.png", 20, "Name\tScore")).toBe(false);
  // A big screenshot is a picture first, not a file to split up.
  expect(await paste("screenshot.png", 1_200_000, "")).toBe(true);
  await expect(page.getByRole("alert").filter({ hasText: "screenshot.png is a picture" })).toBeVisible();
  await expect(chips.getByRole("listitem")).toHaveCount(1);
});

test("Escape warns before it throws away something you wrote", async ({ page }) => {
  const warning = page.getByRole("alert").filter({ hasText: "Press Escape or Back again" });
  await startEmptyChat(page);
  await chatMenu(page, "Paste answer back");
  const dialog = page.getByRole("dialog", { name: "Paste answer back" });
  // Nothing written yet, so one press closes it.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await chatMenu(page, "Paste answer back");
  const answer = dialog.getByLabel("Its answer");
  await answer.fill("A long answer from another AI.");
  await page.keyboard.press("Escape");
  await expect(warning).toBeInViewport();
  await expect(answer).toHaveValue("A long answer from another AI.");
  // Going back to writing takes the warning away, and it counts from the start again.
  await answer.press("End");
  await page.keyboard.type(" More.");
  await expect(warning).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(warning).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // The same when changing a message.
  await send(page, "What is a river?");
  await expect(answers(page)).toHaveCount(1);
  const edit = page.getByLabel("Edit your message");
  await questions(page).hover();
  await questions(page).getByRole("button", { name: "Edit" }).click();
  await page.keyboard.press("Escape");
  await expect(edit).toHaveCount(0);
  await questions(page).hover();
  await questions(page).getByRole("button", { name: "Edit" }).click();
  await edit.fill("What is a river, and where does it start?");
  await page.keyboard.press("Escape");
  await expect(warning).toBeVisible();
  await expect(edit).toHaveValue("What is a river, and where does it start?");
  await page.keyboard.press("Escape");
  await expect(edit).toHaveCount(0);
});
