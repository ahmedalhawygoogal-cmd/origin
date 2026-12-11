import { cn } from "@/lib/utils";

type Tone = "neutral" | "accent" | "success" | "danger" | "muted" | "info";

/* Soft pills that sit quietly in a card. */
const tones: Record<Tone, string> = {
  neutral: "bg-surface text-ink border-ink/15",
  accent: "bg-accent text-accent-fg border-transparent",
  success: "bg-[#eaf7ee] text-[#166534] border-transparent",
  danger: "bg-[#fdecef] text-[#991b1b] border-transparent",
  muted: "bg-paper-2 text-ink-soft border-transparent",
  info: "bg-[#eaf5f8] text-[#0e7490] border-transparent",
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
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold tracking-wide",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
