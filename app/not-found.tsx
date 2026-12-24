import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="h-dvh overflow-y-auto px-5 py-16 sm:px-12">
      <h1 className="text-2xl font-bold">This page doesn&apos;t exist</h1>
      <p className="mt-3 text-lg">The address may be wrong. Your chats are still saved in this browser.</p>
      <Link className="btn-main mt-6" href="/">Go to your chats</Link>
    </main>
  );
}
