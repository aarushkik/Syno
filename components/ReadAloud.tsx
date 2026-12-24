"use client";
import { CircleStop, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { IconButton } from "./ui";

/** Markdown as it should sound: no symbols, and code is only mentioned. */
const speakable = (text: string) =>
  text.replace(/```[\s\S]*?(?:```|$)/g, " (code) ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^\s*\|?[-:| ]+\|?\s*$/gm, "").replace(/[#*_`>|]|\$\$/g, " ").replace(/[ \t]+/g, " ").trim();

/** Reads an answer with a voice that is built into the device. Voices that work over the internet aren't used. */
export function ReadAloud({ text }: { text: string }) {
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
  if (!voices.length) return null;
  const start = () => {
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(speakable(text));
    speech.voice = voices.find((v) => v.default) ?? voices.find((v) => v.lang.startsWith(navigator.language.slice(0, 2))) ?? voices[0]!;
    speech.onend = speech.onerror = () => setReading(false);
    window.speechSynthesis.speak(speech);
    setReading(true);
  };
  return <IconButton label={reading ? "Stop reading" : "Read aloud"} icon={reading ? CircleStop : Volume2} size={16} aria-pressed={reading} onClick={() => (reading ? setReading(false) : start())} />;
}
