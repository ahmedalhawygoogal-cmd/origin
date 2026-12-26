"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Link2, ShieldOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { useStudio, type Scene } from "@/lib/data";

/** 32 lowercase hex characters: matches the SQL check on `scenes.share_token`. */
function newShareToken() {
  const webCrypto = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    webCrypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID().replaceAll("-", "");
  }
  throw new Error("Secure random number generator is unavailable.");
}

export function ShareSceneDialog({
  open,
  scene,
  onClose,
}: {
  open: boolean;
  scene: Scene;
  onClose: () => void;
}) {
  const { actions } = useStudio();
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const token = scene.share_token ?? null;
  const path = token ? `/share/${token}` : "";

  async function copyLink() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/share/${token}`);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Clipboard access can be blocked; the field is selectable as a fallback.
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={() => {
        setConfirmRevoke(false);
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="m-auto w-[min(460px,92vw)] max-w-[92vw] overflow-visible border-0 bg-transparent p-0 text-ink backdrop:bg-ink/55"
    >
      <div className="manga-panel animate-ink-in max-h-[85dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-paper-2/60 px-4 py-3">
          <h2 className="flex items-center gap-2 font-manga text-[16px] leading-tight">
            <Link2 className="h-4 w-4 text-accent" />
            {t("share.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-4">
          <p className="text-[12.5px] leading-relaxed text-muted">{t("share.body")}</p>

          {token ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-[10.5px] font-bold text-ok">
                <Check className="h-3 w-3" />
                {t("share.active")}
              </span>

              <label className="block">
                <span className="mb-1.5 block text-[12px] font-bold text-ink">
                  {t("share.link")}
                </span>
                <input
                  readOnly
                  dir="ltr"
                  value={path}
                  onFocus={(event) => event.currentTarget.select()}
                  className={`${inputClass} font-mono text-[11.5px]`}
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={copyLink}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? t("share.copied") : t("share.copy")}
                </Button>
                <a
                  href={path}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-paper-2"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {t("share.open")}
                </a>
              </div>

              <div className="border-t border-line pt-3">
                {confirmRevoke ? (
                  <div className="space-y-2">
                    <p className="text-[12px] leading-relaxed text-[#991b1b]">
                      {t("share.revokeConfirm")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          actions.setSceneShareToken(scene.id, null);
                          setConfirmRevoke(false);
                        }}
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        {t("share.revoke")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmRevoke(false)}>
                        {t("common.cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmRevoke(true)}>
                    <ShieldOff className="h-3.5 w-3.5" />
                    {t("share.revoke")}
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-paper-2 px-2 py-0.5 text-[10.5px] font-bold text-muted">
                {t("share.inactive")}
              </span>
              <Button
                size="md"
                variant="primary"
                onClick={() => actions.setSceneShareToken(scene.id, newShareToken())}
              >
                <Link2 className="h-4 w-4" />
                {t("share.create")}
              </Button>
            </>
          )}

          <p className="text-[11px] leading-relaxed text-muted">{t("share.note")}</p>
        </div>
      </div>
    </dialog>
  );
}
