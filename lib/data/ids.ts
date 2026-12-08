import { uid } from "@/lib/utils";

/**
 * Every entity id in the Supabase schema is a uuid, so anything created locally
 * must be a uuid too — otherwise the first upsert fails. `crypto.randomUUID` is
 * available in every browser this app targets and in Node 19+.
 */
export function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return uid(prefix);
}
