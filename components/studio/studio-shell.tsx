"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, PenLine, Settings } from "lucide-react";
import { QuotaBadge } from "@/components/quota-badge";
import { useAppSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { getProject, useStudio } from "@/lib/data";

const tabs = [
  { href: "bible", label: "nav.bible", icon: BookOpen },
  { href: "script", label: "nav.script", icon: PenLine },
  { href: "settings", label: "nav.settings", icon: Settings },
] as const;

export type StudioTabId = (typeof tabs)[number]["href"];

/**
 * Slim hairline workspace tab strip rendered by each project sub-page under
 * its own minimal header. Never shown inside the Scene editor or Reader.
 */
export function StudioTabs({
  projectId,
  active,
}: {
  projectId: string;
  active: StudioTabId;
}) {
  return (
    <nav
      className="no-print grid grid-cols-3 border-t border-line text-center"
      aria-label={t("nav.script")}
    >
      {tabs.map((tab) => {
        const href = `/p/${projectId}/${tab.href}`;
        const isActive = tab.href === active;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={href}
            prefetch
            aria-current={isActive ? "page" : undefined}
            className="studio-tab flex items-center justify-center gap-1.5 whitespace-nowrap px-1 py-2.5 text-center"
          >
            <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
            {t(tab.label)}
          </Link>
        );
      })}
    </nav>
  );
}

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
        <div className="rounded-2xl border border-line bg-surface px-6 py-7">
          <p className="font-manga text-[20px] leading-tight">
            هذا العالم غير موجود
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            ربما حُذف، أو أن الرابط قديم. كل العوالم في لوحتك.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex h-10 items-center rounded-full border border-line px-4 text-[13px] font-bold"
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
      <main
        className={cn(
          "workspace-container mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col overflow-x-clip",
          isReadRoute
            ? "max-w-4xl px-0 pb-10 pt-0 sm:px-4"
            : isSceneRoute
              ? "px-2 pb-0 pt-0 sm:px-4"
              : "px-3 pb-28 pt-0 sm:px-4",
        )}
      >
        {/* No key on the content wrapper: switching studio tabs should not
            remount the page subtree or drop scroll/input state. */}
        <div
          data-active-tab={activeTab}
          className="animate-origin-enter flex min-w-0 flex-1 flex-col"
        >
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
