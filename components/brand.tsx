import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0 text-ink", className)}
    >
      {/* Subtle crimson spark at the nib tip */}
      <g className="text-accent" stroke="currentColor" strokeLinecap="round">
        <path
          d="M11.5 21.5L11.5 18.7M11.5 24.3L11.5 27M8.7 22.9L6 22.9M14.3 22.9L17 22.9"
          strokeWidth="1.35"
          opacity="0.88"
        />
        <path
          d="M9.4 20.8L7.7 19.1M13.6 25L15.3 26.7M13.6 20.8L15.3 19.1M9.4 25L7.7 26.7"
          strokeWidth="1.15"
          opacity="0.62"
        />
        <circle cx="11.5" cy="22.9" r="1.25" fill="currentColor" stroke="none" />
      </g>

      {/* Fountain pen barrel collar & nib */}
      <path
        d="M21.8 5.2L26.8 10.2L24.5 12.5L19.5 7.5L21.8 5.2Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 7.5L13.6 12.1L12.1 21.4L21.4 19.9L24.5 12.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Nib slit & breather hole */}
      <path
        d="M12.1 21.4L17.4 16.1"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <circle cx="18.3" cy="15.2" r="1.35" fill="currentColor" />
    </svg>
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
