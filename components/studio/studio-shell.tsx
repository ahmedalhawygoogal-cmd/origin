"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, BookOpen, PenLine, Settings } from "lucide-react";
import { Brand } from "@/components/brand";
import { AgentEntryButton } from "@/components/agent/agent-entry-button";
import { QuotaBadge } from "@/components/quota-badge";
import { useAppSettings } from "@/lib/settings";
import { MockPanel } from "@/components/studio/mock-panel";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { getProject, useStudio } from "@/lib/data";

const tabs = [
  { href: "bible", label: "nav.bible", icon: BookOpen },
  { href: "script", label: "nav.script", icon: PenLine },
  { href: "settings", label: "nav.settings", icon: Settings },
] as const;

export function StudioShell({
  projectId,
  children,
}: {
  projectId: string;
  children: React.ReactNode;
}) {
  const { db, hydrated } = useStudio();
  const { settings } = useAppSettings();
  const pathname = usePathname();

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-muted">
        {t("common.loading")}
      </div>
    );
  }

  const project = getProject(db, projectId);

  if (!project) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="rounded-2xl border border-ink/12 bg-surface px-6 py-7">
          <p className="font-manga text-[20px] leading-tight">
            هذا العالم غير موجود
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            ربما حُذف، أو أن الرابط قديم. كل العوالم في لوحتك.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex h-10 items-center rounded-full border border-ink/20 px-4 text-[13px] font-bold"
          >
            {t("nav.backToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  const activeTab =
    tabs.find((tab) => {
      const href = `/p/${projectId}/${tab.href}`;
      return (
        pathname.startsWith(href) ||
        (tab.href === "script" && pathname.includes(`/p/${projectId}/scene/`))
      );
    })?.href ?? "script";

  const isSceneRoute = pathname.includes("/scene/");
  const isReadRoute = pathname === `/p/${projectId}/read` || pathname.endsWith("/read");

  return (
    <div className="flex min-h-dvh max-w-full flex-col overflow-x-clip">
      {!isReadRoute ? (
        <header className="no-print sticky top-0 z-30 border-b border-ink/10 bg-paper" dir="rtl">
          <div className="workspace-container mx-auto max-w-3xl px-3 sm:px-4">
            {/* Brand line: wordmark right, tools left. */}
            <div className="flex h-14 items-center justify-between gap-1.5 sm:gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                <Link href="/dashboard" className="shrink-0" aria-label="Origin">
                  <Brand withTagline={false} />
                </Link>
                <Link
                  href={`/p/${projectId}`}
                  dir="auto"
                  className="bidi min-w-0 max-w-[32vw] truncate text-[12px] font-medium text-ink sm:max-w-[220px] sm:text-[12.5px]"
                  title={project.title}
                >
                  {project.title}
                </Link>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <AgentEntryButton />
                <QuotaBadge className="hidden shrink-0 lg:flex" />
                <MockPanel />
                <Link
                  href="/dashboard"
                  prefetch
                  aria-label={t("common.back")}
                  title={t("common.back")}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink active:bg-surface-3"
                >
                  <ArrowRight className="h-5 w-5" />
                </Link>
              </div>
            </div>

            {/* Three studio tabs distributed evenly across full width. */}
            <nav
              className="grid grid-cols-3 border-t border-ink/10 text-center"
              aria-label={t("nav.script")}
            >
              {tabs.map((tab) => {
                const href = `/p/${projectId}/${tab.href}`;
                const active = tab.href === activeTab;
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.href}
                    href={href}
                    prefetch
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "studio-tab flex items-center justify-center gap-1.5 whitespace-nowrap px-1 py-2.5 text-center",
                    )}
                  >
                    <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
                    {t(tab.label)}
                  </Link>
                );
              })}
            </nav>
          </div>
        </header>
      ) : null}

      <main
        className={cn(
          "workspace-container mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col overflow-x-clip",
          isReadRoute
            ? "px-3 pb-10 pt-3 sm:px-4 sm:pt-6"
            : isSceneRoute
              ? "px-2 pb-0 pt-1.5 sm:px-4 sm:pt-3"
              : "px-3 pb-28 pt-3 sm:px-4 sm:pt-5",
        )}
      >
        <div key={activeTab} className="animate-origin-enter flex min-w-0 flex-1 flex-col">
          {children}
        </div>
      </main>

      {!isSceneRoute && !isReadRoute && settings.showQuotaPill ? (
        <div className="no-print pointer-events-none fixed bottom-2 start-2 z-20 max-w-[calc(100vw-1rem)] lg:hidden">
          <QuotaBadge className="pointer-events-auto bg-surface" />
        </div>
      ) : null}
    </div>
  );
}
