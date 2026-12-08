import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/30 bg-[#171208]",
        className,
      )}
    >
      <span className="absolute h-4 w-4 rounded-full border border-accent/80" />
      <span className="absolute h-1.5 w-1.5 rounded-full bg-accent" />
      <span className="absolute start-1.5 top-1.5 h-1 w-1 rounded-full bg-accent/50" />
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
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark />
      <span className="flex flex-col leading-tight">
        <span className="brand-latin text-[19px] font-semibold text-fg">
          Origin
        </span>
        {withTagline ? (
          <span className="text-[11px] text-muted">{t("brand.tagline")}</span>
        ) : null}
      </span>
    </span>
  );
}
