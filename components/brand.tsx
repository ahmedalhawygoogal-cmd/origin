import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid h-9 w-9 shrink-0 place-items-center border-2 border-ink bg-accent text-accent-fg shadow-[2px_2px_0_var(--ink)]",
        className,
      )}
    >
      <span className="absolute h-4 w-4 rounded-full border-2 border-accent-fg/90" />
      <span className="absolute h-1.5 w-1.5 rounded-full bg-accent-fg" />
      <span className="absolute start-1.5 top-1.5 h-1 w-1 rounded-full bg-accent-fg/60" />
    </span>
  );
}

export function Brand({
  className,
  withTagline = true,
}: {
  className?: string;
  withTagline?: boolean;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="brand-latin text-[19px] font-black tracking-tight text-ink">
          Origin
        </span>
        {withTagline ? (
          <span className="truncate text-[10.5px] font-medium text-muted">
            {t("brand.tagline")}
          </span>
        ) : null}
      </span>
    </span>
  );
}
