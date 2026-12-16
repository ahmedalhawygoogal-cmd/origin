import { Suspense } from "react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";

export default function AgentPage() {
  return (
    <Suspense
      fallback={
        <div
          dir="rtl"
          className="flex min-h-dvh items-center justify-center bg-[#FAF6EE] text-sm font-bold text-[#6B6458]"
        >
          جارٍ فتح الوكيل الإبداعي…
        </div>
      }
    >
      <AgentWorkspace />
    </Suspense>
  );
}
