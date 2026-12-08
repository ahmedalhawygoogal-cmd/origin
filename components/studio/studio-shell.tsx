"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronRight, PenLine, Settings } from "lucide-react";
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
        <p className="text-lg font-medium">هذا العالم غير موجود</p>
        <p className="text-sm text-muted">
          ربما حُذف، أو أن الرابط قديم. كل العوالم في لوحتك.
        </p>
        <Link
          href="/dashboard"
          className="rounded-xl border border-line-strong px-4 py-2 text-sm hover:bg-surface-2"
        >
          {t("nav.backToDashboard")}
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
        <div className="relative mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href="/dashboard" className="shrink-0" aria-label="Origin">
            <Brand withTagline={false} />
          </Link>

          <ChevronRight className="h-4 w-4 shrink-0 text-muted/50 rotate-180" />

          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium text-fg/90">
              {project.title}
            </p>
          </div>

          <QuotaBadge className="hidden md:flex" />
          <MockPanel />
        </div>

        <nav className="mx-auto flex max-w-6xl items-center gap-1 px-3">
          {tabs.map((tab) => {
            const href = `/p/${projectId}/${tab.href}`;
            const active =
              pathname.startsWith(href) ||
              (tab.href === "script" &&
                pathname.includes(`/p/${projectId}/scene/`));
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={href}
                className={cn(
                  "relative flex items-center gap-1.5 px-3 py-2.5 text-[13px] transition-colors",
                  active
                    ? "text-fg"
                    : "text-muted hover:text-fg/80",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {t(tab.label)}
                {active ? (
                  <span className="absolute inset-x-2 -bottom-px h-px bg-accent" />
                ) : null}
              </Link>
            );
          })}
          <Link
            href="/dashboard"
            className="ms-auto px-2 py-2.5 text-[12px] text-muted hover:text-fg"
          >
            {t("nav.backToDashboard")}
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">{children}</main>

      <div className="fixed bottom-3 start-3 z-20 md:hidden">
        <QuotaBadge className="bg-surface/95" />
      </div>
    </div>
  );
}
