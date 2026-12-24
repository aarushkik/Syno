"use client";
import { X } from "lucide-react";
import { pickSkill, SKILLS } from "@/lib/skills";
import { wantsStyle } from "@/lib/style";
import { useWs } from "./hooks";
import { Modal } from "./Modal";

function Chip({ name, help, onOff }: { name: string; help: string; onOff: () => void }) {
  return (
    <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-accent-soft pl-3 pr-1 text-sm text-accent max-sm:max-w-32" title={help}>
      <span className="truncate">{name}</span>
      <button type="button" aria-label={`Turn off ${name}`} className="inline-flex size-6 items-center justify-center rounded-full hover:bg-hover" onClick={onOff}><X size={14} aria-hidden /></button>
    </span>
  );
}

/** Only appears when a skill will be used. */
export function SkillChip({ text, value, onOff }: { text: string; value: string; onOff: () => void }) {
  const skill = pickSkill(text, value);
  return skill && <Chip name={skill.name} help={skill.help} onOff={onOff} />;
}

/** Only appears when the person's writing style will be used. */
export function StyleChip({ text, value, onOff }: { text: string; value: string; onOff: () => void }) {
  const style = useWs((s) => s.settings.style);
  return style && wantsStyle(text, value) ? <Chip name="My style" help="Writes like you" onOff={onOff} /> : null;
}

export function SkillDialog({ value, onPick, onClose }: { value: string; onPick: (id: string) => void; onClose: () => void }) {
  const options = [{ id: "auto", name: "Automatic", help: "Picks one when it fits your message" }, { id: "off", name: "None", help: "Plain answers" }, ...SKILLS];
  return (
    <Modal title="Choose a skill" onClose={onClose}>
      <p className="mt-1 text-sm text-soft">How the AI should help in this chat.</p>
      <div role="radiogroup" aria-label="Skill" className="mt-3 max-h-[55dvh] overflow-y-auto">
        {options.map((s) => (
          <label key={s.id} className="flex min-h-11 items-center gap-3 rounded-sm px-2 py-1.5 hover:bg-hover">
            <input type="radio" name="skill" className="size-5 shrink-0 accent-accent" checked={value === s.id} onChange={() => onPick(s.id)} />
            <span><span className="text-sm font-medium">{s.name}</span><span className="block text-xs text-soft">{s.help}</span></span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-end"><button type="button" className="btn-main" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
