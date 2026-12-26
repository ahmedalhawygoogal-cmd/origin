import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Landing point for magic links and email confirmation links. Supabase sends a
 * one-time `code`; exchanging it writes the session cookies through the server
 * client, so the browser is signed in by the time it reaches /dashboard.
 */
/** Valid host[:port] only: no userinfo, path, whitespace or control chars. */
const HOST_PATTERN =
  /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*|\[[0-9a-f:]+\])(?::\d{1,5})?$/;

function parseHost(raw: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(",")[0].trim().toLowerCase();
  if (!first || !HOST_PATTERN.test(first)) return null;
  try {
    const parsed = new URL(`https://${first}`);
    return parsed.host === first ? first : null;
  } catch {
    return null;
  }
}

function hostFromUrl(value: string | undefined, prefixHttps = false): string | null {
  if (!value) return null;
  try {
    const raw = prefixHttps && !/^https?:\/\//i.test(value) ? `https://${value}` : value;
    return parseHost(new URL(raw).host);
  } catch {
    return null;
  }
}

function hostnameOf(host: string): string {
  return host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
}

function isLocalDevHost(host: string): boolean {
  if (process.env.NODE_ENV === "production") return false;
  const name = hostnameOf(host);
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]";
}

/**
 * The origin the browser actually used. `request.url` carries the internal bind
 * address behind a proxy, so forwarded headers are used only when the host is
 * on the allowlist and the scheme is safe.
 */
function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const fallback = url.origin;

  const allowedHosts = new Set<string>();
  const requestHost = parseHost(url.host);
  if (requestHost) allowedHosts.add(requestHost);
  const siteHost = hostFromUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (siteHost) allowedHosts.add(siteHost);
  const vercelHost = hostFromUrl(process.env.VERCEL_URL, true);
  if (vercelHost) allowedHosts.add(vercelHost);

  const forwardedHost = parseHost(request.headers.get("x-forwarded-host"));
  if (!forwardedHost) return fallback;

  const rawProto = request.headers.get("x-forwarded-proto");
  const proto = rawProto
    ? rawProto.split(",")[0].trim().toLowerCase()
    : url.protocol.replace(":", "").toLowerCase();
  if (proto !== "https" && proto !== "http") return fallback;
  if (proto === "http" && !isLocalDevHost(forwardedHost)) return fallback;

  if (!allowedHosts.has(forwardedHost) && !isLocalDevHost(forwardedHost)) {
    return fallback;
  }

  return `${proto}://${forwardedHost}`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = requestOrigin(request);
  const code = url.searchParams.get("code");
  const requestedNext = url.searchParams.get("next") ?? "/dashboard";
  // Only ever redirect within this origin.
  const next =
    requestedNext.startsWith("/") && !requestedNext.startsWith("//")
      ? requestedNext
      : "/dashboard";

  if (!code) {
    return NextResponse.redirect(new URL("/auth?error=callback", origin));
  }

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/auth?error=callback", origin));
  }

  return NextResponse.redirect(new URL(next, origin));
}
