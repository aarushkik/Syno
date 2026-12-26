import { defineConfig, devices } from "@playwright/test";

// Each group gets its own server, because the demo AI counts messages and test errors per server.
const all = [
  { name: "chat", port: 3111 },
  { name: "errors", port: 3112 },
  { name: "handoff", port: 3117 },
  { name: "screens", port: 3113 },
  { name: "quality", port: 3119 },
  { name: "smart", port: 3123 },
  { name: "split", port: 3124 },
  { name: "bring-in", port: 3125 },
  { name: "connectors", port: 3126 },
  { name: "style", port: 3127 },
  { name: "extras", port: 3128 },
  { name: "layout", port: 3121 },
  { name: "speed", port: 3122 },
  { name: "long", port: 3114 },
  { name: "features", port: 3120 },
  { name: "nodemo", port: 3118 },
  { name: "safety", port: 3116 },
  { name: "search", port: 3129 },
];

// GROUPS=chat,split runs only those, and starts only their servers.
const wanted = process.env.GROUPS?.split(",");
const groups = all.filter((g) => !wanted || wanted.includes(g.name));

export default defineConfig({
  testDir: "tests/browser",
  // More at once makes the timing-sensitive tests unreliable.
  workers: 5,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: "list",
  use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, trace: "retain-on-failure" },
  projects: groups.map(({ name, port }) => ({ name, testMatch: new RegExp(`(${name})\\.spec\\.ts`), use: { baseURL: `http://localhost:${port}` }, ...(name === "speed" && groups.some((g) => g.name === "long") ? { dependencies: ["long"] } : {}) })),
  webServer: groups.map(({ name, port }) => ({
    command: `npx next start -p ${port}`,
    port,
    env: { SYNTAVI_DEV_MENU: "1", SYNTAVI_DEMO_DELAY_MS: "8", SYNTAVI_DEMO: name === "nodemo" ? "off" : "on" },
  })),
});
