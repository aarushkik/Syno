import { createFakeProvider, type FakeProvider } from "./fake";
import { noProvider } from "./none";
import type { Provider } from "./types";

// Kept on globalThis because Next.js can load this file more than once,
// and every copy must share the same message count.
const shared = globalThis as typeof globalThis & { syntaviFake?: FakeProvider };

export function getFakeProvider(): FakeProvider {
  return (shared.syntaviFake ??= createFakeProvider({ delayMs: Number(process.env.SYNTAVI_DEMO_DELAY_MS) || 35, dailyLimit: Number(process.env.SYNTAVI_DEMO_MESSAGES) || 50 }));
}

/** The AI connection the website uses. Swap the real one in here. */
export function getProvider(): Provider {
  return demoOn() ? getFakeProvider() : noProvider;
}

/** SYNTAVI_DEMO=off turns the demo AI off. */
const demoOn = () => process.env.SYNTAVI_DEMO?.trim().toLowerCase() !== "off";

export const devMenuEnabled = () =>
  demoOn() && (process.env.NODE_ENV === "development" || process.env.SYNTAVI_DEV_MENU === "1");
