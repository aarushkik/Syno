"use client";
import { Lightbulb } from "lucide-react";
import { pickSkill, SKILLS } from "@/lib/skills";
import { Menu } from "./ui";

/** Shows which skill the next message will use, and lets the person change it. */
export function SkillPicker({ text, value, onPick }: { text: string; value: string; onPick: (id: string) => void }) {
  const skill = pickSkill(text, value);
  const name = value === "off" ? "Off" : skill ? skill.name : "Auto";
  return (
    <Menu label={`Skill: ${name}`} align="start" className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-sm px-2 text-sm hover:bg-hover ${skill ? "bg-accent-soft font-medium text-accent" : "text-soft"}`} items={[
      { label: "Auto", hint: "Picks one when it fits your message", checked: value === "auto", onSelect: () => onPick("auto") },
      { label: "Off", hint: "Sends no extra instructions", checked: value === "off", onSelect: () => onPick("off") },
      null,
      ...SKILLS.map((s) => ({ label: s.name, hint: s.help, checked: value === s.id, onSelect: () => onPick(s.id) })),
    ]}><Lightbulb size={16} aria-hidden /><span className={skill ? "" : "max-sm:hidden"}>{skill || value === "off" ? name : "Skill"}</span></Menu>
  );
}
