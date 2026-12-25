"use client";
import { useEffect, useState } from "react";
import { isFestive } from "@/lib/app/season";
import { useWs } from "./hooks";

/** True in December, unless it is turned off in Settings. */
export function useFestive(): boolean {
  const wanted = useWs((s) => s.settings.festive);
  const [season, setSeason] = useState(false);
  // Read after loading, because the server's date can differ from the person's.
  useEffect(() => setSeason(isFestive(new Date())), []);
  return wanted && season;
}

export function Logo({ size = 28 }: { size?: number }) {
  const festive = useFestive();
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden><rect x="1.5" y="1.5" width="61" height="61" rx="14" fill="#141b2d" stroke="#56658f" strokeWidth={3} /><path d="M13 19C27 19 30 32 46 32" fill="none" stroke="#4cc49b" strokeWidth={5} strokeLinecap="round" /><path d="M13 32H46" fill="none" stroke="#ec8d64" strokeWidth={5} strokeLinecap="round" /><path d="M13 45C27 45 30 32 46 32" fill="none" stroke="#7fb0ff" strokeWidth={5} strokeLinecap="round" /><circle cx="48" cy="32" r="6.5" fill="#fff" /></svg>
      {festive && (
        <svg viewBox="0 0 64 48" className="hat absolute" style={{ width: size * 0.92, left: size * -0.32, top: size * -0.46 }} role="img" aria-label="Santa hat" data-testid="santa-hat">
          <path d="M10 37C12 16 26 5 42 8c9 2 15 9 17 18-6-5-11-6-15-4 4 5 7 10 8 15Z" fill="#c8322b" />
          <path d="M42 8c9 2 15 9 17 18-6-5-11-6-15-4-3-5-5-9-2-14Z" fill="#a32520" />
          <circle cx="58" cy="28" r="6" fill="#fff" stroke="#d5dfe1" strokeWidth="1.500" />
          <rect x="4" y="34" width="54" height="12" rx="6" fill="#fff" stroke="#d5dfe1" strokeWidth="1.500" />
        </svg>
      )}
    </span>
  );
}
