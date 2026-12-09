import { cn } from "@/lib/utils";

type Tone = "neutral" | "accent" | "success" | "danger" | "muted" | "info";

/* Sharp ink badges, like a stamp in the margin of a manga page. */
const tones: Record<Tone, string> = {
  neutral: "bg-surface text-ink border-ink",
  accent: "bg-accent text-accent-fg border-ink",
  success: "bg-[#dcfce7] text-[#166534] border-ink",
  danger: "bg-[#fee2e2] text-[#991b1b] border-ink",
  muted: "bg-paper-2 text-ink-soft border-ink",
  info: "bg-[#dff2f7] text-[#0e7490] border-ink",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10.5px] font-bold tracking-wide",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
