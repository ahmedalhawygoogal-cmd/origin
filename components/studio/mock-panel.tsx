"use client";

import { useState } from "react";
import { FlaskConical, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import { useStudio } from "@/lib/data";
import { cn } from "@/lib/utils";

/**
 * Development-only controls. These exist because the fallback paths are part
 * of the product: if they cannot be triggered on demand, nobody tests them.
 */
export function MockPanel() {
  const { db, actions } = useStudio();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Nothing in this panel is true against real data: the failure switch only
  // reaches the mock client and no studio is seeded on a server. Hide it.
  if (usesSupabase) return null;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("mock.panel")}
        title={t("mock.panel")}
        onClick={() => setOpen((v) => !v)}
        className={cn(open && "border-ink bg-paper-2 text-ink")}
      >
        <FlaskConical className="h-4 w-4" />
      </Button>

      {open ? (
        <div className="animate-ink-in absolute end-0 top-11 z-40 w-[min(280px,86vw)] rounded-2xl border border-line bg-surface p-3.5 shadow-lg">
          <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
            <span className="font-manga text-[14px] leading-tight">
              {t("mock.panel")}
            </span>
            <button
              onClick={() => setOpen(false)}
              aria-label={t("common.close")}
              className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-paper-2 p-2.5">
            <input
              type="checkbox"
              checked={db.simulateFailure}
              onChange={(event) => actions.setSimulateFailure(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="text-[12px] leading-relaxed">
              <span className="block text-fg/90">{t("mock.fail")}</span>
              <span className="block text-[11px] text-muted">
                {t("mock.failOn")}
              </span>
            </span>
          </label>

          <button
            onClick={() => setConfirmReset(true)}
            className="mt-2 flex w-full items-center gap-2 rounded-xl border border-line bg-surface px-2.5 py-2 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t("mock.reset")}
          </button>

          <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
            {t("mock.banner")}
          </p>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmReset}
        title={t("mock.reset")}
        body={t("mock.resetConfirm")}
        confirmLabel={t("mock.reset")}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => actions.resetAll()}
      />
    </>
  );
}
