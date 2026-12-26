import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { isDemo } from "@/lib/models/details";
import { getProvider } from "@/lib/providers";

export const metadata: Metadata = { title: "Privacy" };
export const dynamic = "force-dynamic";

export default async function Privacy() {
  const models = await getProvider().listModels().catch(() => null);
  const demo = !!models?.length && models.every(isDemo);
  const none = models?.length === 0;
  return (
    <main className="h-dvh overflow-y-auto px-5 py-10">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="mb-10 inline-flex items-center gap-2.5 font-serif text-[22px] font-bold"><Logo />Syntavi</Link>
      <div className="prose">
        <h1>Privacy</h1>
        <p><strong>Your chats are saved in this browser, on this device. What you send to an AI leaves the browser.</strong></p>
        <h2>What is saved, and where</h2>
        <p>Your chats, projects, notes, pins, files, settings, and message counts are stored in this browser (in IndexedDB). Your light or dark theme is also kept in local storage. There are no accounts, and this site keeps no copy of your chats.</p>
        <ul>
          <li>Clearing this site&apos;s data in your browser deletes everything. Settings can export a copy first.</li>
          <li>Anyone who can use this browser can read your chats, so take care on a shared computer.</li>
          <li>Private windows forget everything when you close them. Some browsers also delete data from sites you haven&apos;t opened for a while.</li>
        </ul>
        <h2>What leaves the browser</h2>
        <ul>
          <li><strong>When you press Send, Try again, or Continue:</strong> the text shown in “What gets sent” goes to this site&apos;s server. {none ? "No AI is connected right now, so sending is turned off." : demo ? "Right now this is a preview with sample answers. Your text isn't passed to OpenAI, Anthropic, Google, or anyone else." : "The server passes it to the company that runs the model you picked. With “Pick for me”, the site picks the model, and another company may finish the answer if the first one stops. You can turn that off in Settings. That company has its own privacy rules."} The site is built not to save or log your text.</li>
          <li><strong>When you use the GitHub connector:</strong> your browser asks GitHub for the public project you named, so GitHub can see that. The other connectors only show made-up samples for now, and contact nobody.</li>
          <li><strong>When you use Handoff:</strong> nothing is sent by this site. The text is copied, and goes wherever you paste it.</li>
          <li><strong>When you open the site:</strong> whoever hosts it can see normal visit details, like your internet address.</li>
        </ul>
        <p>If you use “Write like me”, your sample stays on this device. A short list of habits and one or two of your sentences go along when you ask a model to write something.</p>
        <p>Files you add stay in the browser until a message uses them. There are no ads, no tracking, and no cookies.</p>
        <p><Link href="/">Back to your chats</Link></p>
      </div>
      </div>
    </main>
  );
}
