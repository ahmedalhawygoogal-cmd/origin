"use client";

import { Suspense } from "react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { useStudio } from "@/lib/data";

function AgentPageContent() {
  const { authEpoch } = useStudio();
  // Remounting on sign-out / account switch drops all user-scoped local state
  // and runs the workspace unmount cleanup for streams and fetches.
  return <AgentWorkspace key={authEpoch} />;
}

export default function AgentPage() {
  return (
    <Suspense
      fallback={
        <div
          dir="rtl"
          className="flex min-h-dvh items-center justify-center bg-[#FAF6EE] px-4 text-center text-sm font-bold text-[#6B6458]"
        >
          جارٍ فتح الوكيل الإبداعي…
        </div>
      }
    >
      <AgentPageContent />
    </Suspense>
  );
}
