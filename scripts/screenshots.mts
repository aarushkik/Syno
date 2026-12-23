// Takes pictures of every screen at 1280px and 360px, light and dark. Usage: tsx scripts/screenshots.mts <folder>
// Needs a build first (npm run build). Starts its own server.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";

const out = process.argv[2] ?? "test-results/screens";
const url = "http://localhost:3115";
mkdirSync(out, { recursive: true });
const server = spawn("node_modules/.bin/next", ["start", "-p", "3115"], { env: { ...process.env, SYNTAVI_DEMO_DELAY_MS: "1" }, stdio: "ignore" });
const browser = await chromium.launch();

async function shoot(width: number, theme: "light" | "dark") {
  const page: Page = await browser.newPage({ viewport: { width, height: width < 500 ? 640 : 800 }, colorScheme: theme });
  page.setDefaultTimeout(10_000);
  const shot = async (name: string) => {
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}-${width}-${theme}.png` });
  };
  const open = async (hash: string) => page.evaluate((h) => { location.hash = h; }, hash);
  await page.goto(url);
  await page.getByRole("button", { name: "Try the sample project" }).waitFor();
  await shot("welcome");
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.getByText("Retry (uses 1 message)").waitFor();
  await shot("chat");
  const chat = await page.evaluate(() => location.hash);
  if (width < 1024) {
    await page.getByRole("button", { name: /^What gets sent/ }).click();
    await shot("panel");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Menu" }).click();
    await shot("menu");
    await page.keyboard.press("Escape");
  }
  await open(await page.locator('main a[href^="#/project/"]').getAttribute("href") ?? "");
  await page.getByLabel("Instructions").waitFor();
  await shot("project");
  await page.locator("main").evaluate((m) => m.scrollTo(0, m.scrollHeight));
  await shot("project-end");
  await open("/settings");
  await shot("settings");
  await open("/usage");
  await shot("usage");
  await open(chat);
  for (const [button, name] of [["Handoff", "handoff"], ["Paste answer back", "paste"]] as const) {
    if (!(await page.getByRole("button", { name: button }).count())) continue;
    await page.getByRole("button", { name: button }).click();
    await shot(name);
    await page.keyboard.press("Escape");
  }
  for (const path of ["privacy", "no-such-page"]) {
    await page.goto(`${url}/${path}`);
    await shot(path);
  }
  await page.close();
}

try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  await Promise.all([shoot(1280, "light"), shoot(1280, "dark"), shoot(360, "light"), shoot(360, "dark")]);
} finally {
  await browser.close();
  server.kill();
}
