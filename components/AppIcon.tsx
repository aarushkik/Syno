import { Bug, Calendar, Code, FileText, HardDrive, Mail, MessagesSquare, Plug, type LucideIcon } from "lucide-react";

// Plain icons on purpose. The companies' own logos have rules about where they may be used.
const ICONS: Record<string, LucideIcon> = { github: Code, "google-drive": HardDrive, gmail: Mail, "google-calendar": Calendar, notion: FileText, slack: MessagesSquare, linear: Bug };

export function AppIcon({ id }: { id: string }) {
  const Icon = ICONS[id] ?? Plug;
  return <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent"><Icon size={20} aria-hidden /></span>;
}
