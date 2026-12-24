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

export function Logo({ size = 24 }: { size?: number }) {
  const festive = useFestive();
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden><rect width="64" height="64" rx="14" fill="#0c5e69" /><rect x="11" y="14" width="42" height="36" rx="5" fill="#fff" /><rect x="11" y="26" width="28" height="11" fill="#ffea3d" /></svg>
      {festive && (
        <svg viewBox="0 0 64 48" className="hat absolute" style={{ width: size * 1.05, left: size * -0.36, top: size * -0.44 }} role="img" aria-label="Santa hat" data-testid="santa-hat">
          <path d="M10 37C12 16 26 5 42 8c9 2 15 9 17 18-6-5-11-6-15-4 4 5 7 10 8 15Z" fill="#c8322b" />
          <path d="M42 8c9 2 15 9 17 18-6-5-11-6-15-4-3-5-5-9-2-14Z" fill="#a32520" />
          <circle cx="58" cy="28" r="6" fill="#fff" stroke="#d5dfe1" strokeWidth="1.500" />
          <rect x="4" y="34" width="54" height="12" rx="6" fill="#fff" stroke="#d5dfe1" strokeWidth="1.500" />
        </svg>
      )}
    </span>
  );
}
