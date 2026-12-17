"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, Loader2, Sparkles } from "lucide-react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { cn } from "@/lib/utils";

function stepCountLabel(count: number): string {
  if (count === 1) return "خطوة واحدة";
  if (count === 2) return "خطوتان";
  if (count >= 3 && count <= 10) return `${count} خطوات`;
  return `${count} خطوة`;
}

/**
 * One calm, collapsible progress tracker per turn.
 * It renders only real backend step events: active, done, or error.
 */
export function AgentStepsTracker({
  steps,
  running,
}: {
  steps: AgentStep[];
  running: boolean;
}) {
  const [expanded, setExpanded] = useState(running);
  const wasRunningRef = useRef(running);

  useEffect(() => {
    const wasRunning = wasRunningRef.current;
    wasRunningRef.current = running;
    if (running && !wasRunning) {
      setExpanded(true);
      return;
    }
    if (!running && wasRunning) {
      // Collapse to one clean summary line as soon as the turn settles.
      setExpanded(false);
    }
  }, [running]);

  const hasError = steps.some((step) => step.status === "error");
  const activeStep = [...steps]
    .reverse()
    .find((step) => step.status === "active" && running);
  const lastStep = steps[steps.length - 1];
  const activeLabel = activeStep
    ? formatStepLabel(activeStep)
    : running && lastStep
      ? formatStepLabel(lastStep)
      : running
        ? "يحلل طلبك…"
        : "";

  const summary = hasError
    ? `توقّف التنفيذ (${stepCountLabel(steps.length)})`
    : `اكتمل (${stepCountLabel(steps.length)})`;

  return (
    <section
      dir="rtl"
      aria-label="خطوات تنفيذ الوكيل"
      className={cn(
        "agent-msg-enter w-full min-w-0 self-end overflow-hidden rounded-2xl border transition-colors duration-200 sm:max-w-[88%]",
        running
          ? "border-[#C58B2A]/30 bg-[#FBF3E2]/85 [html[data-theme='dark']_&]:border-accent/25 [html[data-theme='dark']_&]:bg-surface-2"
          : hasError
            ? "border-[#B91C1C]/25 bg-[#FEF2F2]/70 [html[data-theme='dark']_&]:border-[#F87171]/30 [html[data-theme='dark']_&]:bg-[#B91C1C]/10"
            : "border-[#1C1B18]/10 bg-white/80 [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface",
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-right transition-colors hover:bg-[#1C1B18]/[0.025] [html[data-theme='dark']_&]:hover:bg-white/[0.03]"
      >
        <span
          className={cn(
            "grid h-7 w-7 shrink-0 place-items-center rounded-full border",
            running
              ? "border-[#C58B2A]/30 bg-[#F5E6C4] text-[#B57F24] [html[data-theme='dark']_&]:bg-[#C58B2A]/20 [html[data-theme='dark']_&]:text-[#F2C374]"
              : hasError
                ? "border-[#B91C1C]/25 bg-[#FEE2E2] text-[#991B1B]"
                : "border-[#15803D]/20 bg-[#15803D]/10 text-[#15803D] [html[data-theme='dark']_&]:border-[#4ADE80]/25 [html[data-theme='dark']_&]:bg-[#15803D]/15 [html[data-theme='dark']_&]:text-[#86EFAC]",
          )}
        >
          {running ? (
            <Sparkles className="agent-thinking-icon h-3.5 w-3.5" />
          ) : hasError ? (
            <AlertCircle className="h-3.5 w-3.5" />
          ) : (
            <Check className="agent-check-in h-3.5 w-3.5" />
          )}
        </span>

        <span className="min-w-0 flex-1">
          {running ? (
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[12px] font-bold text-[#7A510D] [html[data-theme='dark']_&]:text-[#F2C374]">
                {activeLabel}
              </span>
              <span
                aria-hidden="true"
                className="inline-flex shrink-0 items-center gap-1 text-[#B57F24] [html[data-theme='dark']_&]:text-[#F2C374]"
              >
                <span className="agent-thinking-dot" />
                <span className="agent-thinking-dot" />
                <span className="agent-thinking-dot" />
              </span>
            </span>
          ) : (
            <span className="block truncate text-[12px] font-bold text-[#4A463E] [html[data-theme='dark']_&]:text-ink-soft">
              {summary}
            </span>
          )}
        </span>

        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-[#8A8378] transition-transform duration-200",
            expanded && "rotate-180",
          )}
        />
      </button>

      <div
        className="collapsible-grid agent-steps-collapse"
        data-open={expanded ? "true" : "false"}
      >
        <div className="collapsible-inner">
          <ol className="space-y-1 border-t border-[#1C1B18]/8 px-3 py-2 [html[data-theme='dark']_&]:border-ink/15">
            {steps.map((step) => {
              const settledActive = step.status === "active" && !running;
              const state = settledActive ? "done" : step.status;
              return (
                <li
                  key={step.id}
                  className="flex min-w-0 items-center gap-2 py-0.5 text-[11.5px] font-semibold"
                >
                  <span
                    className={cn(
                      "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                      state === "active"
                        ? "border-[#C58B2A]/40 bg-[#F5E6C4] text-[#B57F24]"
                        : state === "error"
                          ? "border-[#B91C1C]/30 bg-[#FEE2E2] text-[#991B1B]"
                          : "border-[#15803D]/25 bg-[#15803D]/10 text-[#15803D] [html[data-theme='dark']_&]:border-[#4ADE80]/25 [html[data-theme='dark']_&]:text-[#86EFAC]",
                    )}
                  >
                    {state === "active" ? (
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    ) : state === "error" ? (
                      <AlertCircle className="h-2.5 w-2.5" />
                    ) : (
                      <Check className="agent-check-in h-2.5 w-2.5" />
                    )}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      state === "active"
                        ? "text-[#7A510D] [html[data-theme='dark']_&]:text-[#F2C374]"
                        : state === "error"
                          ? "text-[#991B1B]"
                          : "text-[#5B554A] [html[data-theme='dark']_&]:text-ink-soft",
                    )}
                  >
                    {formatStepLabel(step)}
                  </span>
                </li>
              );
            })}

            {running && !activeStep ? (
              <li className="flex items-center gap-2 py-0.5 text-[11.5px] font-semibold text-[#8A8378] [html[data-theme='dark']_&]:text-muted">
                <span className="grid h-4 w-4 shrink-0 place-items-center">
                  <span className="h-1.5 w-1.5 rounded-full border border-current" />
                </span>
                <span>بانتظار الخطوة التالية…</span>
              </li>
            ) : null}
          </ol>
        </div>
      </div>
    </section>
  );
}
