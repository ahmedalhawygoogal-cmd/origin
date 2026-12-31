"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  assertSupabaseConfigured,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
  usesSupabase,
} from "@/lib/supabase/config";
import {
  BOOK_GENERIC_ERROR_MESSAGE,
  BOOK_POLL_GENERIC_ERROR_MESSAGE,
  BOOK_POLL_UNAVAILABLE_MESSAGE,
  BOOK_SESSION_MESSAGE,
  friendlyBookBackendError,
  friendlyPollError,
  isMissingBookBackendError,
  newPublishedBookToken,
  normalizePollCounts,
  toPublishedBook,
  type BookPollCount,
  type PublishedBook,
  type PublishedChapter,
  type PublicBookMode,
} from "../book-publish";

export interface LoadMyPublishedBookResult {
  book: PublishedBook | null;
  unavailable: boolean;
  error: string | null;
}

export interface PublishBookInput {
  projectId: string;
  title: string;
  authorName: string | null;
  defaultMode: PublicBookMode;
  chapters: PublishedChapter[];
  token?: string | null;
}

export interface PublishBookResult {
  book: PublishedBook | null;
  unavailable: boolean;
  error: string | null;
}

export interface UnpublishBookResult {
  ok: boolean;
  unavailable: boolean;
  error: string | null;
}

export interface VoteBookPollResult {
  counts: BookPollCount[] | null;
  unavailable: boolean;
  error: string | null;
}

function logError(scope: string, error: unknown): void {
  console.warn(
    `[origin] ${scope}:`,
    error instanceof Error ? error.message : error,
  );
}

/**
 * Loads the signed-in writer's published snapshot for one project. Missing
 * table/RPC errors are returned as a friendly Arabic message, never thrown.
 */
export async function loadMyPublishedBook(
  projectId: string,
): Promise<LoadMyPublishedBookResult> {
  if (!usesSupabase) {
    return { book: null, unavailable: false, error: null };
  }
  try {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      return { book: null, unavailable: false, error: BOOK_SESSION_MESSAGE };
    }

    const { data, error } = await supabase
      .from("published_books")
      .select("token, title, author_name, default_mode, chapters, updated_at")
      .eq("project_id", projectId)
      .maybeSingle();

    if (error) {
      const missing = isMissingBookBackendError(error);
      logError("published book load failed", error.message);
      return {
        book: null,
        unavailable: missing,
        error: friendlyBookBackendError(error),
      };
    }

    return {
      book: data ? toPublishedBook(data) : null,
      unavailable: false,
      error: null,
    };
  } catch (error) {
    logError("published book load failed", error);
    return {
      book: null,
      unavailable: false,
      error: BOOK_GENERIC_ERROR_MESSAGE,
    };
  }
}

/**
 * Creates or updates the single published snapshot for a project. The token
 * stays stable across updates so the shared link does not change.
 */
export async function publishProjectBook(
  input: PublishBookInput,
): Promise<PublishBookResult> {
  if (!usesSupabase) {
    return {
      book: null,
      unavailable: false,
      error: BOOK_GENERIC_ERROR_MESSAGE,
    };
  }
  try {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      return { book: null, unavailable: false, error: BOOK_SESSION_MESSAGE };
    }

    let token = input.token?.trim() ?? "";
    if (!token) {
      const { data: existing, error: existingError } = await supabase
        .from("published_books")
        .select("token")
        .eq("project_id", input.projectId)
        .maybeSingle();
      if (existingError) {
        const missing = isMissingBookBackendError(existingError);
        logError("published book token lookup failed", existingError.message);
        return {
          book: null,
          unavailable: missing,
          error: friendlyBookBackendError(existingError),
        };
      }
      const existingToken = (existing as { token?: unknown } | null)?.token;
      token =
        typeof existingToken === "string" && existingToken.trim()
          ? existingToken
          : newPublishedBookToken();
    }

    const { data, error } = await supabase
      .from("published_books")
      .upsert(
        {
          token,
          project_id: input.projectId,
          title: input.title,
          author_name: input.authorName,
          default_mode: input.defaultMode,
          chapters: input.chapters,
        },
        { onConflict: "project_id" },
      )
      .select("token, title, author_name, default_mode, chapters, updated_at")
      .single();

    if (error) {
      const missing = isMissingBookBackendError(error);
      logError("published book publish failed", error.message);
      return {
        book: null,
        unavailable: missing,
        error: friendlyBookBackendError(error),
      };
    }

    return {
      book: toPublishedBook(data),
      unavailable: false,
      error: null,
    };
  } catch (error) {
    logError("published book publish failed", error);
    return {
      book: null,
      unavailable: false,
      error: BOOK_GENERIC_ERROR_MESSAGE,
    };
  }
}

/** Deletes the snapshot, which immediately revokes the public link. */
export async function unpublishProjectBook(
  projectId: string,
): Promise<UnpublishBookResult> {
  if (!usesSupabase) {
    return {
      ok: false,
      unavailable: false,
      error: BOOK_GENERIC_ERROR_MESSAGE,
    };
  }
  try {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      return { ok: false, unavailable: false, error: BOOK_SESSION_MESSAGE };
    }

    const { error } = await supabase
      .from("published_books")
      .delete()
      .eq("project_id", projectId);

    if (error) {
      const missing = isMissingBookBackendError(error);
      logError("published book unpublish failed", error.message);
      return {
        ok: false,
        unavailable: missing,
        error: friendlyBookBackendError(error),
      };
    }

    return { ok: true, unavailable: false, error: null };
  } catch (error) {
    logError("published book unpublish failed", error);
    return {
      ok: false,
      unavailable: false,
      error: BOOK_GENERIC_ERROR_MESSAGE,
    };
  }
}

let publicAnonClient: SupabaseClient | null = null;

function getPublicAnonClient(): SupabaseClient {
  assertSupabaseConfigured();
  if (!publicAnonClient) {
    publicAnonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return publicAnonClient;
}

/** Sends one anonymous reader vote and returns fresh counts for the chapter. */
export async function voteBookPoll(
  token: string,
  chapterId: string,
  optionIndex: number,
  voterKey: string,
): Promise<VoteBookPollResult> {
  if (!isSupabaseConfigured) {
    return {
      counts: null,
      unavailable: true,
      error: BOOK_POLL_UNAVAILABLE_MESSAGE,
    };
  }
  try {
    const supabase = getPublicAnonClient();
    const { data, error } = await supabase.rpc("vote_book_poll", {
      p_token: token,
      p_chapter_id: chapterId,
      p_option_index: optionIndex,
      p_voter_key: voterKey,
    });

    if (error) {
      const missing = isMissingBookBackendError(error);
      logError("book poll vote failed", error.message);
      return {
        counts: null,
        unavailable: missing,
        error: friendlyPollError(error),
      };
    }

    return {
      counts: normalizePollCounts(data),
      unavailable: false,
      error: null,
    };
  } catch (error) {
    logError("book poll vote failed", error);
    return {
      counts: null,
      unavailable: false,
      error: BOOK_POLL_GENERIC_ERROR_MESSAGE,
    };
  }
}
