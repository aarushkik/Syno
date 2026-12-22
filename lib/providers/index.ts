import { createFakeProvider, type FakeProvider } from "./fake";
import type { Provider } from "./types";

// Kept on globalThis because Next.js can load this file more than once,
// and every copy must share the same message count.
const shared = globalThis as typeof globalThis & { syntaviFake?: FakeProvider };

export function getFakeProvider(): FakeProvider {
  return (shared.syntaviFake ??= createFakeProvider({ delayMs: Number(process.env.SYNTAVI_DEMO_DELAY_MS) || 35 }));
}

/** The AI connection the website uses. Swap the real one in here. */
export function getProvider(): Provider {
  return getFakeProvider();
}

export const devMenuEnabled = () =>
  process.env.NODE_ENV === "development" || process.env.SYNTAVI_DEV_MENU === "1";
