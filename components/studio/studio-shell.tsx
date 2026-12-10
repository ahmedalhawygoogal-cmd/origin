"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronLeft, PenLine, Settings, UserRound } from "lucide-react";
import { Brand } from "@/components/brand";
import { QuotaBadge } from "@/components/quota-badge";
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
        <div className="manga-panel px-6 py-7">
          <p className="font-manga text-[20px] leading-tight">
            هذا العالم غير موجود
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            ربما حُذف، أو أن الرابط قديم. كل العوالم في لوحتك.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex h-10 items-center border-2 border-ink bg-surface px-4 text-[13px] font-bold shadow-[2px_2px_0_var(--ink)]"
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

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper">
        <div className="relative mx-auto flex h-14 max-w-6xl items-center gap-2.5 px-3 sm:gap-3 sm:px-4">
          <Link href="/dashboard" className="shrink-0" aria-label="Origin">
            <Brand withTagline={false} />
          </Link>

          <span className="h-6 w-px shrink-0 bg-ink/25" aria-hidden />

          <div className="min-w-0 flex-1">
            <p
              dir="auto"
              className="bidi truncate text-[13px] font-bold text-ink sm:text-[13.5px]"
            >
              {project.title}
            </p>
            <p className="truncate text-[10.5px] text-muted">
              {t(`nav.${activeTab}`)}
            </p>
          </div>

          <QuotaBadge className="hidden lg:flex" />
          <MockPanel />
        </div>

        {/* Tabs scroll inside this strip, never inside the page. */}
        <nav className="mx-auto max-w-6xl px-2 sm:px-3">
          <div className="tab-strip items-stretch gap-1">
            {tabs.map((tab) => {
              const href = `/p/${projectId}/${tab.href}`;
              const active = tab.href === activeTab;
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 border-2 border-b-0 px-2.5 py-2 text-[12.5px] font-bold transition-colors sm:px-3",
                    active
                      ? "border-ink bg-surface text-ink"
                      : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t(tab.label)}
                </Link>
              );
            })}

            <Link
              href="/profile"
              className="flex shrink-0 items-center gap-1 border-2 border-b-0 border-transparent px-2.5 py-2 text-[12.5px] font-bold text-muted hover:text-ink"
            >
              <UserRound className="h-3.5 w-3.5" />
              {t("nav.profile")}
            </Link>

            <Link
              href="/dashboard"
              className="ms-auto flex shrink-0 items-center gap-1 px-2 py-2 text-[11.5px] font-bold text-muted hover:text-accent"
            >
              {t("nav.backToDashboard")}
              <ChevronLeft className="h-3 w-3" />
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-4 sm:pt-6">
        {children}
      </main>

      <div className="fixed bottom-2 start-2 z-20 max-w-[calc(100vw-1rem)] lg:hidden">
        <QuotaBadge className="bg-surface/95" />
      </div>
    </div>
  );
}
