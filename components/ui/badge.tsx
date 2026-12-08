import { cn } from "@/lib/utils";

type Tone = "neutral" | "accent" | "success" | "danger" | "muted" | "info";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-3 text-fg/80 border-line-strong",
  accent: "bg-[#2a2110] text-accent border-[#4a3a1c]",
  success: "bg-[#0f241c] text-success border-[#1c4436]",
  danger: "bg-[#241013] text-danger border-[#452028]",
  muted: "bg-surface-2 text-muted border-line",
  info: "bg-[#141a2e] text-[#9aa7ff] border-[#283152]",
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
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
