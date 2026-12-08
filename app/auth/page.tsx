import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("auth.title") };

/** Only same-origin paths are accepted as a post-login destination. */
function safeNext(value: string | string[] | undefined): string {
  const candidate = typeof value === "string" ? value : null;
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return "/dashboard";
  }
  return candidate;
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <AuthForm
      next={safeNext(params.next)}
      callbackError={params.error === "callback"}
    />
  );
}
