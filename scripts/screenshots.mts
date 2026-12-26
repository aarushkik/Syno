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
  const page: Page = await browser.newPage({ viewport: { width, height: width < 500 ? 640 : 860 }, colorScheme: theme });
  page.setDefaultTimeout(10_000);
  const phone = width < 1024;
  const shot = async (name: string) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${name}-${width}-${theme}.png` });
  };
  const open = (hash: string) => page.evaluate((h) => { location.hash = h; }, hash);
  const send = async (text: string) => {
    await page.getByLabel("Message", { exact: true }).fill(text);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.getByRole("button", { name: "Stop", exact: true }).waitFor({ state: "detached" });
    await page.waitForTimeout(150);
  };
  const pick = async (name: string) => {
    await page.getByRole("button", { name: /^(?:All models, using|Model:) / }).click();
    await page.locator("[data-option]").filter({ hasText: name }).first().click();
  };
  await page.goto(url);
  await page.getByRole("button", { name: "Try the sample project" }).waitFor();
  await shot("welcome");
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await page.getByLabel("Message", { exact: true }).waitFor();
  await shot("empty-chat");
  await send("What happens in the mitochondria?");
  await pick("Claude");
  await send("Make a short plan for studying chapters 4 to 6.");
  await shot("chat");
  await page.locator("article[data-role=assistant]").last().getByRole("button", { name: "Regenerate" }).click();
  await page.getByRole("menuitem", { name: /^Answer with ChatGPT/ }).click();
  await page.getByRole("button", { name: "Compare answers" }).waitFor();
  await page.getByRole("button", { name: "Compare answers" }).click();
  await shot("compare");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^(?:All models, using|Model:) / }).click();
  await shot("models");
  await page.keyboard.press("Escape");
  await page.locator("article[data-role=assistant]").last().getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: /^Details/ }).click();
  await shot("details");
  if (phone) {
    await page.getByRole("button", { name: /^Chat options/ }).click();
    await page.getByRole("menuitemcheckbox", { name: "See what gets sent" }).click();
    await shot("panel");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Show side list" }).click();
    await shot("side-list");
    await page.keyboard.press("Escape");
  }
  for (const [item, name] of [[/^Hand off/, "handoff"], [/^Paste answer/, "paste"]] as const) {
    await page.getByRole("button", { name: /^Chat options/ }).click();
    await page.getByRole("menuitem", { name: item }).click();
    await shot(name);
    await page.keyboard.press("Escape");
  }
  await open((await page.locator('main a[href^="#/project/"]').getAttribute("href"))!.slice(1));
  await page.getByLabel("Instructions").waitFor();
  await shot("project");
  await page.getByRole("button", { name: /^cell-notes/ }).click();
  await shot("file");
  await page.keyboard.press("Escape");
  await open("/connectors");
  await page.getByRole("button", { name: "Connect Gmail" }).click();
  await shot("connect");
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await shot("connectors");
  await open("/style");
  await page.getByLabel(/^Your writing/).fill("hey Maya!! so i finally finished the poster and it's honestly pretty good lol. i'm gonna bring it tomorrow, don't worry about the tape. also can you grab markers? we're totally gonna win this thing! hey! quick update, the glue didn't dry so i'm gonna redo the corner tonight.");
  await page.getByRole("button", { name: "Learn my style" }).click();
  await shot("style");
  for (const name of ["settings", "usage"]) {
    await open(`/${name}`);
    await shot(name);
  }
  await open("/");
  await shot("home");
  await page.getByLabel("Message", { exact: true }).fill("/");
  await shot("prompts");
  await page.getByLabel("Message", { exact: true }).fill("");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: "Bring in from Claude" }).click();
  await page.getByLabel(/Paste a prompt/).fill("You said:\nHow do plants eat?\nClaude responded:\nThey make sugar from light.");
  await shot("bring-in");
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+k");
  await shot("search");
  await page.keyboard.press("Escape");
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
