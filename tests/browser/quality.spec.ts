import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { panel, send } from "./helpers";

test.use({ actionTimeout: 5_000 });

type Check = (name: string) => Promise<void>;

/** Visits every screen and dialog, with awkwardly long names, and runs a check on each. */
async function everyScreen(page: Page, phone: boolean, check: Check) {
  const longName = "Averyveryverylongprojectnamewithoutanyspaces and then some more words after it";
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try the sample project" })).toBeVisible();
  await check("welcome");
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/mitochondria/);
  await check("empty chat");
  await page.getByLabel("Model", { exact: true }).selectOption("demo/thinker");
  await send(page, `Look at https://example.com/${"long-address-".repeat(12)} please`);
  await page.getByRole("button", { name: "Test errors" }).click();
  await check("error menu");
  await page.getByRole("button", { name: "model_down" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await send(page, "this one fails");
  await check("chat with an error");
  if (phone) {
    await page.getByRole("button", { name: /^What gets sent/ }).click();
    await expect(panel(page)).toBeInViewport();
    await page.waitForTimeout(300);
    await check("what gets sent");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Menu" }).click();
    await page.waitForTimeout(300);
    await check("menu");
    await page.keyboard.press("Escape");
  }
  const dialogs = [["Handoff", "Close"], ["Paste answer back", "Cancel"], ["Rename", "Cancel"], ["Delete", "Cancel"]] as const;
  for (const [open, close] of dialogs) {
    await page.locator("main").getByRole("button", { name: open, exact: true }).click();
    await check(`${open} dialog`);
    await page.getByRole("dialog").getByRole("button", { name: close }).click();
  }
  await page.locator('main a[href^="#/project/"]').click();
  await page.getByLabel("Name", { exact: true }).fill(longName);
  await page.getByLabel("New to-do").fill(longName);
  await page.getByRole("button", { name: "Add to-do" }).click();
  await expect(page.getByLabel("To-dos, number 2")).toBeVisible();
  await check("project");
  for (const [hash, heading] of [["settings", "Settings"], ["usage", "Usage"]] as const) {
    await page.evaluate((h) => { location.hash = `/${h}`; }, hash);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await page.waitForTimeout(100);
    await check(hash);
  }
  await page.goto("/privacy");
  await check("privacy");
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("doesn't exist");
  await check("404");
}

for (const theme of ["light", "dark"] as const)
  test(`no serious accessibility problems, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    const problems: string[] = [];
    await everyScreen(page, false, async (name) => {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      for (const v of violations) problems.push(`${name}: [${v.impact}] ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    });
    expect(problems).toEqual([]);
  });

test.setTimeout(40_000);
test("nothing is cut off or overlapping at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const problems: string[] = [];
  await everyScreen(page, true, async (name) => {
    problems.push(...(await page.evaluate((screen) => {
      const found: string[] = [];
      const label = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
      const root = document.querySelector("dialog[open]") ?? document.querySelector("aside[aria-modal]") ?? document.body;
      const seen = [...root.querySelectorAll<HTMLElement>("*")].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest("[inert], .sr-only, svg") && el.getClientRects().length);
      const scrolls = (el: Element) => { for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return !["MAIN", "BODY", "HTML"].includes(p.tagName); return false; };
      if (document.documentElement.scrollWidth > innerWidth) found.push("the page scrolls sideways");
      for (const el of seen) {
        const r = el.getBoundingClientRect();
        if (r.width > 1 && (r.left < -1 || r.right > innerWidth + 1) && !scrolls(el)) found.push(`${label(el)} goes past the edge`);
        const style = getComputedStyle(el);
        if (style.overflowX === "hidden" && el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== "ellipsis" && !el.querySelector("[tabindex],textarea,pre") && el.getAttribute("role") !== "img") found.push(`${label(el)} is cut off`);
      }
      const controls = seen.filter((el) => el.matches("button, a, input, select, textarea") && !el.classList.contains("-translate-y-20"));
      for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
        const [a, b] = [controls[i]!.getBoundingClientRect(), controls[j]!.getBoundingClientRect()];
        const samePane = controls[i]!.closest("[role=region], form, header") === controls[j]!.closest("[role=region], form, header");
        if (samePane && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) found.push(`${label(controls[i]!)} overlaps ${label(controls[j]!)}`);
      }
      return found.map((f) => `${screen}: ${f}`);
    }, name)));
  });
  expect([...new Set(problems)]).toEqual([]);
});

test("a 300-message chat types and scrolls smoothly on a slow computer", async ({ page }) => {
  test.setTimeout(90_000);
  const chatId = "big";
  const text = "Here is a normal answer with **bold words**, a list, and some code.\n\n- one thing\n- another thing\n\n```js\nconst x = 1;\n```\n\nIt goes on for a few more sentences so that it looks like a real one. ".repeat(3);
  const data = {
    app: "Syntavi", version: 2, projects: [], chats: [{ id: chatId, projectId: null, title: "Big chat", modelId: "demo/quick", createdAt: 1, updatedAt: 1, removed: [], forced: [] }],
    messages: Array.from({ length: 300 }, (_, i) => ({ id: `m${i}`, chatId, order: i, role: i % 2 ? "assistant" : "user", content: i % 2 ? `${i}. ${text}` : `Question ${i} about topic ${i % 17}`, createdAt: 1, status: "complete", ...(i % 2 ? { modelId: "demo/quick", modelName: "Demo Quick" } : {}) })),
  };
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({ name: "big.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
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
