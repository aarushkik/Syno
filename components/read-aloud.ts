"use client";
import { useEffect, useState } from "react";

/** Markdown as it should sound: no symbols, and code is only mentioned. */
const speakable = (text: string) =>
  text.replace(/```[\s\S]*?(?:```|$)/g, " (code) ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^\s*\|?[-:| ]+\|?\s*$/gm, "").replace(/[#*_`>|]|\$\$/g, " ").replace(/[ \t]+/g, " ").trim();

/** Reads an answer with a voice that is built into the device. Voices that work over the internet aren't used. */
export function useReadAloud(text: string) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const speech = window.speechSynthesis as SpeechSynthesis | undefined;
    if (!speech) return;
    const load = () => setVoices(speech.getVoices().filter((v) => v.localService));
    load();
    speech.addEventListener?.("voiceschanged", load);
    return () => speech.removeEventListener?.("voiceschanged", load);
  }, []);
  useEffect(() => (reading ? () => window.speechSynthesis.cancel() : undefined), [reading]);
  const start = () => {
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(speakable(text));
    speech.voice = voices.find((v) => v.default) ?? voices.find((v) => v.lang.startsWith(navigator.language.slice(0, 2))) ?? voices[0]!;
    speech.onend = speech.onerror = () => setReading(false);
    window.speechSynthesis.speak(speech);
    setReading(true);
  };
  return { can: voices.length > 0, reading, toggle: () => (reading ? setReading(false) : start()) };
}
