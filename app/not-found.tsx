import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="h-dvh overflow-y-auto px-5 py-10">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="mb-10 inline-flex items-center gap-2.5 font-serif text-[22px] font-bold"><Logo />Syntavi</Link>
      <h1 className="font-serif text-2xl font-semibold">This page doesn&apos;t exist</h1>
      <p className="mt-3 text-lg">The address may be wrong. Your chats are still saved in this browser.</p>
      <Link className="btn-main mt-6" href="/">Go to your chats</Link>
      </div>
    </main>
  );
}
