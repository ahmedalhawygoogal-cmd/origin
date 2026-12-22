import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
  usesSupabase,
} from "@/lib/supabase/config";

/** Routes that need a signed-in user. `/auth` stays public; `/` gates signed-out users. */
const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/profile", "/agent", "/p"];

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function middleware(request: NextRequest) {
  // Mock mode has no accounts: everything is open, exactly as in Phase 1.
  if (!usesSupabase || !isSupabaseConfigured) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getUser() validates the token with Supabase, unlike getSession().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // First-visit auth gate: signed-out visitors land on the auth screen.
  if (!user && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!user && isProtected(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/auth") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Only document routes. Static files, `_next` assets and `/api` handlers are
     * skipped: an API route creates its own Supabase client and refreshes its
     * own cookies, so the middleware round-trip would be pure latency there.
     */
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)",
  ],
};
