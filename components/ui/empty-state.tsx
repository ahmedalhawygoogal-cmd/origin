import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "screentone-soft flex flex-col items-center justify-center border-2 border-dashed border-ink bg-paper px-6 py-12 text-center",
        className,
      )}
    >
      <h3 className="font-manga text-[17px] leading-tight text-ink">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">
        {body}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
