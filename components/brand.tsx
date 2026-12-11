import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function BrandMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/origin-logo.png"
      alt=""
      aria-hidden
      className={cn(
        "h-9 w-9 shrink-0 rounded-xl bg-black object-cover",
        className,
      )}
    />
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
