import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

// The same tests in the engines behind Safari and Firefox. Run with: npm run test:other-browsers
// Left out: "speed" slows the computer in a way only Chrome supports.
const engines = { safari: devices["Desktop Safari"], firefox: devices["Desktop Firefox"] };
const engine = process.env.ENGINE === "firefox" ? "firefox" : "safari";

// Firefox on a Mac needs a settings folder it may write to. This gives it a temporary one.
const home = join(tmpdir(), "syntavi-firefox");
mkdirSync(join(home, "Library/Application Support/Firefox/Profiles"), { recursive: true });

export default defineConfig({
  ...base,
  workers: 3,
  timeout: 60_000,
  use: { ...base.use, ...engines[engine], viewport: { width: 1280, height: 800 }, ...(engine === "firefox" ? { launchOptions: { env: { ...process.env, CFFIXED_USER_HOME: home } } } : {}) },
  projects: base.projects!.filter((p) => p.name !== "speed"),
});
