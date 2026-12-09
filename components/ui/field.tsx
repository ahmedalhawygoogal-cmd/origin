import { cn } from "@/lib/utils";

export const inputClass =
  "w-full min-w-0 rounded-[2px] border-2 border-ink bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/60 transition-shadow focus:outline-none focus:shadow-[3px_3px_0_var(--ink)] disabled:opacity-60";

export const textareaClass =
  "w-full min-w-0 resize-y rounded-[2px] border-2 border-ink bg-surface px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-muted/60 transition-shadow focus:outline-none focus:shadow-[3px_3px_0_var(--ink)] disabled:opacity-60";

export function Label({
  children,
  htmlFor,
  hint,
  className,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-1.5 flex items-baseline justify-between gap-3", className)}>
      <label
        htmlFor={htmlFor}
        className="text-[12.5px] font-bold uppercase tracking-wide text-ink"
      >
        {children}
      </label>
      {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={htmlFor} hint={hint}>
        {label}
      </Label>
      {children}
    </div>
  );
}
