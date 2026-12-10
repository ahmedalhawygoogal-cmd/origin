import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { Brand } from "@/components/brand";
import { MangaReader } from "@/components/studio/manga-reader";
import { t } from "@/lib/i18n";
import { toBlocks } from "@/lib/data/supabase/rows";
import {
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
  usesSupabase,
} from "@/lib/supabase/config";
import { MockSharedScene } from "./mock-shared-scene";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "قراءة مشهد",
  robots: { index: false, follow: false },
};

interface SharedSceneRow {
  title: string | null;
  blocks: unknown;
  summary: string | null;
  status: string | null;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b-2 border-ink bg-paper">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-2 px-3 sm:px-5">
          <Link href="/" aria-label="Origin" className="min-w-0">
            <Brand />
          </Link>
          <span className="shrink-0 border border-ink bg-paper-2 px-1.5 py-0.5 text-[10.5px] font-bold text-ink-soft">
            {t("reader.readOnly")}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 py-6 sm:px-5 sm:py-9">{children}</main>
    </div>
  );
}

function NotFound() {
  return (
    <Shell>
      <div className="manga-panel px-5 py-8 text-center">
        <p dir="auto" className="bidi font-manga text-[20px] leading-tight">
          {t("reader.notFound")}
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex h-10 items-center border-2 border-ink bg-surface px-4 text-[12.5px] font-bold shadow-[2px_2px_0_var(--ink)]"
        >
          {t("nav.backToDashboard")}
        </Link>
      </div>
    </Shell>
  );
}

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Mock mode has no server data: the scene lives in this browser only.
  if (!usesSupabase || !isSupabaseConfigured) {
    return <MockSharedScene token={token} />;
  }

  // A plain anon client: the share link must work with no session and no cookie.
  // RLS exposes only rows with a non-null share_token.
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from("scenes")
    .select("title, blocks, summary, status")
    .eq("share_token", token)
    .maybeSingle();

  if (error) {
    console.error("[origin] shared scene read failed", error.message);
  }

  const row = (data ?? null) as SharedSceneRow | null;
  if (!row) return <NotFound />;

  return (
    <Shell>
      <MangaReader
        title={row.title || t("script.untitled")}
        blocks={toBlocks(row.blocks)}
      />
    </Shell>
  );
}
