"use client";

import { ImageIcon, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCounter } from "@/lib/format";
import { t } from "@/lib/i18n";
import { quotaFor, useStudio } from "@/lib/data";

function Meter({
  label,
  used,
  limit,
  icon,
}: {
  label: string;
  used: number;
  limit: number;
  icon: React.ReactNode;
}) {
  const ratio = Math.min(1, used / limit);
  const exhausted = used >= limit;
  return (
    <div className="min-w-[74px] flex-1">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px]">
        <span className="flex items-center gap-1 font-bold text-ink-soft">
          {icon}
          {label}
        </span>
        <span
          className={cn(
            "font-bold tabular-nums",
            exhausted ? "text-danger" : "text-ink",
          )}
        >
          {formatCounter(used, limit)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-paper-2 sm:h-2">
        <div
          className={cn(
            "h-full",
            exhausted ? "bg-danger" : ratio > 0.7 ? "bg-warning" : "bg-accent-2",
          )}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

export function QuotaBadge({ className }: { className?: string }) {
  const { db } = useStudio();
  const text = quotaFor(db, "text");
  const image = quotaFor(db, "image");

  return (
    <div
      className={cn(
        "flex max-w-full items-center gap-2 rounded-full border border-ink/12 bg-surface px-2.5 py-1.5 sm:gap-3 sm:px-3",
        className,
      )}
      title={t("quota.reset")}
    >
      <Meter
        label={t("quota.text")}
        used={text.used}
        limit={text.limit}
        icon={<Sparkles className="h-3 w-3 text-accent-2" />}
      />
      <div className="h-7 w-px shrink-0 bg-ink/20" />
      <Meter
        label={t("quota.image")}
        used={image.used}
        limit={image.limit}
        icon={<ImageIcon className="h-3 w-3 text-accent-2" />}
      />
    </div>
  );
}
