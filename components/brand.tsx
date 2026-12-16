import { PenTool } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1C1917] ring-1 ring-[#B8863B]/45 shadow-sm",
        className,
      )}
    >
      <PenTool className="h-4 w-4 text-[#C99A4E]" />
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
          <span className="hidden truncate text-[10.5px] font-medium text-muted sm:inline-block">
            {t("brand.tagline")}
          </span>
        ) : null}
      </span>
    </span>
  );
}
