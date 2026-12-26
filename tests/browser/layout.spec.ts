import { expect, test } from "@playwright/test";
import { everyScreen } from "./every-screen";

test.use({ actionTimeout: 5_000 });
test.setTimeout(40_000);

for (const width of [360, 768, 1024, 1920]) test(`nothing is cut off or overlapping at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width < 1024 ? 640 : 800 });
  const problems: string[] = [];
  await everyScreen(page, width < 1024, async (name) => {
    problems.push(...(await page.evaluate((screen) => {
      const found: string[] = [];
      const label = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
      const root = document.querySelector("dialog[open]") ?? document.querySelector("[popover]:popover-open") ?? document.querySelector("aside[aria-modal]") ?? document.body;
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
