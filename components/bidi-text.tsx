import { cn } from "@/lib/utils";

/**
 * Every user- or AI-written field renders through this. `dir="auto"` derives
 * direction from the first strong character; `unicode-bidi: plaintext` keeps
 * each paragraph independent, so mixed Arabic/English dialogue does not drag
 * its punctuation to the wrong edge.
 */
export function BidiText({
  children,
  as: Tag = "span",
  className,
}: {
  children: React.ReactNode;
  as?: "span" | "p" | "div" | "h1" | "h2" | "h3";
  className?: string;
}) {
  return (
    <Tag dir="auto" className={cn("bidi", className)}>
      {children}
    </Tag>
  );
}
