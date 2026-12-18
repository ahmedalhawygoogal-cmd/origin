"use client";

import { useEffect, useState } from "react";
import { usesSupabase } from "@/lib/supabase/config";
import { LandingHero } from "@/components/home/landing-hero";

export default function LandingPage() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (!usesSupabase) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    // The auth client is the heaviest module this page uses, and only one
    // header link depends on it. It loads after the first paint.
    void import("@/lib/supabase/client").then(({ getSupabaseBrowserClient }) => {
      if (!active) return;
      const supabase = getSupabaseBrowserClient();
      void supabase.auth.getSession().then(({ data }) => {
        if (active) setSignedIn(!!data.session);
      });
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) =>
        setSignedIn(!!session),
      );
      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return <LandingHero signedIn={signedIn} />;
}
