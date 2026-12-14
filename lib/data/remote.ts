import { usesSupabase } from "@/lib/supabase/config";
import type { MockDatabase } from "./seed";
import { createSupabaseRemote } from "./supabase/repository";
import type { QuotaSurface } from "./types";

export { isAuthPendingError } from "./supabase/repository";

/**
 * The seam between the local-first store and a server. In mock mode there is no
 * adapter at all; in Supabase mode every screen keeps using the same synchronous
 * snapshot, and this object mirrors changes out and server-authoritative quota
 * decisions in.
 */
export interface RemoteAdapter {
  mode: "supabase";
  /** Loads the signed-in user's whole studio (RLS decides what that means). */
  load: () => Promise<MockDatabase>;
  /** Mirrors an optimistic local transition. Must not throw. */
  apply: (prev: MockDatabase, next: MockDatabase) => void;
  consumeQuota: (surface: QuotaSurface) => Promise<{
    allowed: boolean;
    used: number;
    resetsAt: string | null;
  } | null>;
  refundQuota: (surface: QuotaSurface) => Promise<{ used: number } | null>;
  signOut: () => Promise<void>;
  discardSceneImage?: (input: {
    imageId: string;
    storagePath: string | null;
    restoreActiveId: string | null;
  }) => Promise<void>;
  /**
   * Fires when the browser session appears or disappears, so the store can load
   * the studio after sign-in instead of showing an error on first mount.
   * Returns an unsubscribe function.
   */
  onAuthChange: (listener: (signedIn: boolean) => void) => () => void;
}

let adapter: RemoteAdapter | null = null;

export function getRemoteAdapter(): RemoteAdapter | null {
  if (!usesSupabase) return null;
  // Creating the adapter is cheap; the Supabase client itself is only built on
  // the first query, which never happens in mock mode.
  if (!adapter) adapter = createSupabaseRemote();
  return adapter;
}
