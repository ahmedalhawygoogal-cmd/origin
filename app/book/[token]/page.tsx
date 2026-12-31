import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { Brand } from "@/components/brand";
import { BookReader } from "@/components/studio/book-reader";
import {
  BOOK_BACKEND_MISSING_MESSAGE,
  isMissingBookBackendError,
  normalizePollCounts,
  toPublishedBook,
  type BookPollCount,
} from "@/lib/data/book-publish";
import {
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
  usesSupabase,
} from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "قراءة قصة",
  robots: { index: false, follow: false },
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper" dir="rtl">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-3 sm:px-5">
          <Link href="/" aria-label="Origin" className="min-w-0">
            <Brand withTagline={false} />
          </Link>
          <span className="shrink-0 text-[11px] font-semibold text-muted">
            قصة منشورة
          </span>
        </div>
      </header>
      <main className="min-w-0">{children}</main>
    </div>
  );
}

function UnavailableBook({ hint }: { hint?: string | null }) {
  return (
    <Shell>
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="manga-panel px-5 py-8 text-center">
          <p
            dir="auto"
            className="bidi font-manga text-[20px] leading-tight"
          >
            هذه القصة غير منشورة أو أن الرابط غير صحيح.
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            تأكد من الرابط، أو اطلب من الكاتب رابطًا جديدًا.
          </p>
          {hint ? (
            <p className="mt-3 rounded-xl border border-line bg-paper-2/60 px-3 py-2 text-[11.5px] leading-relaxed text-muted">
              {hint}
            </p>
          ) : null}
          <Link
            href="/"
            className="mt-4 inline-flex h-10 items-center rounded-full border border-line bg-surface px-5 text-[12.5px] font-bold text-ink transition-colors hover:bg-paper-2"
          >
            العودة إلى الرئيسية
          </Link>
        </div>
      </div>
    </Shell>
  );
}

export default async function PublicBookPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Mock mode has no shared server snapshot: real public links need Supabase.
  if (!usesSupabase || !isSupabaseConfigured) {
    return (
      <UnavailableBook hint="الروابط العامة للقصص تحتاج إلى إعداد Supabase." />
    );
  }

  // A plain anon client: the public link must work with no session and no
  // cookie. Each RPC returns only safe public fields for one exact token.
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [bookResult, countsResult] = await Promise.all([
    supabase.rpc("get_public_book", { p_token: token }).maybeSingle(),
    supabase.rpc("get_book_poll_counts", { p_token: token }),
  ]);

  if (bookResult.error) {
    console.error("[origin] public book read failed", bookResult.error.message);
  }
  if (countsResult.error) {
    console.warn(
      "[origin] public book poll counts failed",
      countsResult.error.message,
    );
  }

  const book = toPublishedBook(bookResult.data);
  if (!book) {
    const hint =
      bookResult.error && isMissingBookBackendError(bookResult.error)
        ? BOOK_BACKEND_MISSING_MESSAGE
        : null;
    return <UnavailableBook hint={hint} />;
  }

  const initialCounts: BookPollCount[] = normalizePollCounts(countsResult.data);

  return (
    <Shell>
      <BookReader token={token} book={book} initialCounts={initialCounts} />
    </Shell>
  );
}
