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
    <div className="min-w-[104px]">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="flex items-center gap-1 text-muted">
          {icon}
          {label}
        </span>
        <span
          className={cn(
            "font-medium tabular-nums",
            exhausted ? "text-danger" : "text-fg/85",
          )}
        >
          {formatCounter(used, limit)}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-surface-3">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            exhausted ? "bg-danger" : ratio > 0.7 ? "bg-warning" : "bg-accent",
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
        "flex items-center gap-5 rounded-xl border border-line bg-surface/70 px-3.5 py-2 backdrop-blur",
        className,
      )}
      title={t("quota.reset")}
    >
      <Meter
        label={t("quota.text")}
        used={text.used}
        limit={text.limit}
        icon={<Sparkles className="h-3 w-3" />}
      />
      <div className="h-7 w-px bg-line" />
      <Meter
        label={t("quota.image")}
        used={image.used}
        limit={image.limit}
        icon={<ImageIcon className="h-3 w-3" />}
      />
    </div>
  );
}
