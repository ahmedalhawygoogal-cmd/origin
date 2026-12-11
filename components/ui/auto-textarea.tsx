"use client";

import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type AutoTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/**
 * A textarea that grows with its text, so a long Arabic paragraph is always
 * visible instead of hiding behind a scrollbar.
 *
 * CSS caps the height (`max-h-*`); past the cap the field scrolls. Growth is
 * measured with border-box maths, so padding and the 2px ink border count.
 */
export function AutoTextarea({
  className,
  rows = 1,
  onInput,
  ...props
}: AutoTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  function resize(element: HTMLTextAreaElement) {
    element.style.height = "auto";
    element.style.height = `${
      element.scrollHeight + element.offsetHeight - element.clientHeight
    }px`;
  }

  // Controlled fields change on every keystroke; an uncontrolled one changes on
  // its first paint. Running on each render covers both without a callback.
  useLayoutEffect(() => {
    if (ref.current) resize(ref.current);
  });

  return (
    <textarea
      ref={ref}
      rows={rows}
      {...props}
      onInput={(event) => {
        resize(event.currentTarget);
        onInput?.(event);
      }}
      className={cn("resize-none overflow-y-auto", className)}
    />
  );
}
