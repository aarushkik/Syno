import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { everyScreen } from "./every-screen";

test.use({ actionTimeout: 5_000 });
test.setTimeout(180_000);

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

test.setTimeout(180_000);
