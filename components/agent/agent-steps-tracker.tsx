"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, Loader2 } from "lucide-react";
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
 * One calm, collapsible progress row per turn.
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
      setExpanded(false);
      return;
    }
    if (!running && wasRunning) {
      // Collapse to one quiet summary line as soon as the turn settles.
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
    ? `توقّف · ${stepCountLabel(steps.length)}`
    : `اكتمل · ${stepCountLabel(steps.length)}`;

  return (
    <section dir="rtl" aria-label="خطوات تنفيذ الوكيل" className="agent-msg-enter min-w-0 w-full">
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        className="group inline-flex max-w-full items-center gap-1.5 rounded-md py-0.5 text-[11.5px] font-medium text-[#7A6B54] transition-colors hover:text-[#3A3730] [html[data-theme='dark']_&]:text-muted [html[data-theme='dark']_&]:hover:text-ink"
      >
        {running ? (
          <span
            aria-hidden="true"
            className="inline-flex shrink-0 items-center gap-0.5"
          >
            <span className="agent-thinking-dot" />
            <span className="agent-thinking-dot" />
            <span className="agent-thinking-dot" />
          </span>
        ) : hasError ? (
          <AlertCircle className="h-3 w-3 shrink-0 text-[#B91C1C] [html[data-theme='dark']_&]:text-[#F87171]" />
        ) : (
          <Check className="agent-check-in h-3 w-3 shrink-0 text-[#15803D] [html[data-theme='dark']_&]:text-[#86EFAC]" />
        )}
        <span className="min-w-0 truncate">{running ? activeLabel : summary}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-3 w-3 shrink-0 opacity-70 transition-transform duration-200",
            expanded && "rotate-180",
          )}
        />
      </button>

      <div
        className="collapsible-grid agent-steps-collapse"
        data-open={expanded ? "true" : "false"}
      >
        <div className="collapsible-inner">
          <ol className="mt-1.5 space-y-1.5 border-s border-line/60 ps-3 ms-1">
            {steps.map((step) => {
              const settledActive = step.status === "active" && !running;
              const state = settledActive ? "done" : step.status;
              return (
                <li
                  key={step.id}
                  className="flex min-w-0 items-center gap-2 text-[11.5px] font-medium"
                >
                  <span className="shrink-0">
                    {state === "active" ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#B57F24] [html[data-theme='dark']_&]:text-[#F2C374]" />
                    ) : state === "error" ? (
                      <AlertCircle className="h-3 w-3 text-[#B91C1C] [html[data-theme='dark']_&]:text-[#F87171]" />
                    ) : (
                      <Check className="agent-check-in h-3 w-3 text-[#15803D] [html[data-theme='dark']_&]:text-[#86EFAC]" />
                    )}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      state === "active"
                        ? "text-[#7A510D] [html[data-theme='dark']_&]:text-[#F2C374]"
                        : state === "error"
                          ? "text-[#991B1B] [html[data-theme='dark']_&]:text-[#FCA5A5]"
                          : "text-[#6B6458] [html[data-theme='dark']_&]:text-muted",
                    )}
                  >
                    {formatStepLabel(step)}
                  </span>
                </li>
              );
            })}

            {running && !activeStep ? (
              <li className="flex items-center gap-2 text-[11.5px] font-medium text-[#8A8378] [html[data-theme='dark']_&]:text-muted">
                <span className="h-1 w-1 rounded-full border border-current" />
                <span>بانتظار الخطوة التالية…</span>
              </li>
            ) : null}
          </ol>
        </div>
      </div>
    </section>
  );
}
