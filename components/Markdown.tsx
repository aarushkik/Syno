"use client";
import { Check, Copy, Play } from "lucide-react";
import { Children, isValidElement, memo, useRef, useState } from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { previewPage } from "@/lib/app/preview";
import { PreviewDialog } from "./PreviewDialog";
import { normalizeMath } from "@/lib/app/math";

export function CopyButton({ text, label = "Copy" }: { text: string | (() => string); label?: string }) {
  const [state, setState] = useState("");
  const Icon = state === "Copied" ? Check : Copy;
  return (
    <button type="button" className="icon-btn w-auto gap-1.5 px-2 text-xs" aria-label={state || label} title={label} onClick={async () => {
      try {
        await navigator.clipboard.writeText(typeof text === "string" ? text : text());
        setState("Copied");
      } catch {
        setState("Couldn't copy");
      }
      setTimeout(() => setState(""), 1_500);
    }}><Icon size={16} aria-hidden /><span aria-live="polite" className="empty:hidden">{state}</span></button>
  );
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const code = Children.toArray(children).find(isValidElement<{ className?: string }>);
  const language = /language-([\w+#-]+)/.exec(code?.props.className ?? "")?.[1];
  const [page, setPage] = useState<string | null>(null);
  const canPreview = language === "html" || language === "svg";
  return (
    <div className="overflow-hidden rounded-md border border-line bg-side">
      <div className="flex items-center justify-between border-b border-line pl-3.5 pr-1 text-xs text-soft"><span className="flex-1">{language ?? "code"}</span>{canPreview && <button type="button" className="icon-btn w-auto gap-1.5 px-2 text-xs" onClick={() => setPage(previewPage(language, ref.current?.textContent ?? ""))}><Play size={14} aria-hidden />Preview</button>}<CopyButton label="Copy code" text={() => ref.current?.textContent ?? ""} /></div>
      <pre ref={ref} tabIndex={0} className="overflow-x-auto p-3.5 text-sm">{children}</pre>
      {page !== null && <PreviewDialog page={page} onClose={() => setPage(null)} />}
    </div>
  );
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table"><table>{children}</table></div>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  // Each message already has a heading, so big headings inside it go one level below.
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  // Loading a picture would tell another website that you opened this chat, so it is only a link.
  img: ({ src, alt }) => <a href={typeof src === "string" ? src : undefined} target="_blank" rel="noopener noreferrer">Picture: {alt || "open"}</a>,
};

// Cleaning comes first. Math and code colors are added afterwards, from text that is already safe.
const schema = { ...defaultSchema, attributes: { ...defaultSchema.attributes, code: [["className", /^language-./, "math-inline", "math-display"]] } } as typeof defaultSchema;
const rehype: Options["rehypePlugins"] = [[rehypeSanitize, schema], [rehypeKatex, { throwOnError: false, errorColor: "currentColor", strict: false }], [rehypeHighlight, { plainText: ["math", "text", "txt"] }]];
const remark: Options["remarkPlugins"] = [remarkGfm, [remarkMath, { singleDollarTextMath: false }]];

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={remark} rehypePlugins={rehype} components={components}>{normalizeMath(text)}</ReactMarkdown>;
});
