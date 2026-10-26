"use client";
/** Headline whose words rise in one by one (masked). Keeps real spaces so copied text stays readable. */
import { Fragment } from "react";

export function WordReveal({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const words = text.split(" ");
  return (
    <span className={className}>
      {words.map((w, i) => (
        <Fragment key={`${text}-${i}`}>
          <span className="reveal-word"><span style={{ animationDelay: `${delay + i * 0.07}s` }}>{w}</span></span>
          {i < words.length - 1 && " "}
        </Fragment>
      ))}
    </span>
  );
}
