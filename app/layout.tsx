import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "katex/dist/katex.min.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Syntavi: switch AI models without starting over", template: "%s | Syntavi" },
  description: "Chat with different AI models in one place, and switch without losing your work.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Runs before the first paint so a dark theme doesn't flash white.
const applyTheme = `try{const t=localStorage.getItem("syntavi-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
