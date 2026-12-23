"use client";
import { memo, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

export function CopyButton({ text, label = "Copy" }: { text: string | (() => string); label?: string }) {
  const [state, setState] = useState("");
  return (
    <button className="link" onClick={async () => {
      try {
        await navigator.clipboard.writeText(typeof text === "string" ? text : text());
        setState("Copied");
      } catch {
        setState("Couldn't copy");
      }
      setTimeout(() => setState(""), 1_500);
    }}><span aria-live="polite">{state || label}</span></button>
  );
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  return (
    <div className="overflow-hidden rounded-md border border-line bg-side">
      <div className="flex justify-end border-b border-line px-1"><CopyButton label="Copy code" text={() => ref.current?.textContent ?? ""} /></div>
      <pre ref={ref} tabIndex={0} className="overflow-x-auto p-3 text-sm">{children}</pre>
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

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]} components={components}>{text}</ReactMarkdown>;
});
