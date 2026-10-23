"use client";
/** Markdown renderer for assistant replies: GFM tables, highlighted code blocks with copy buttons. */
import { memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export const Markdown = memo(function Markdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("reply-prose", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

function CodeBlock({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  // Extract language from the <code className="hljs language-xxx"> child.
  const child = Array.isArray(children) ? children[0] : children;
  const props = (child as React.ReactElement<{ className?: string; children?: React.ReactNode }> | null)?.props;
  const lang = /language-([\w-]+)/.exec(props?.className ?? "")?.[1] ?? "text";

  function copy() {
    const text = extractText(props?.children);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="group/code my-3 overflow-hidden rounded-xl border bg-muted/50 text-[0.86em]">
      <div className="flex items-center justify-between border-b bg-muted/60 px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="font-mono">{lang}</span>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-background hover:text-foreground" aria-label="Copy code">
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono leading-relaxed">{children}</pre>
    </div>
  );
}

function extractText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  const el = node as React.ReactElement<{ children?: React.ReactNode }>;
  return extractText(el.props?.children);
}
