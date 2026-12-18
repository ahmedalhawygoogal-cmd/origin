"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Layers,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { AgentEntryButton } from "@/components/agent/agent-entry-button";
import { t } from "@/lib/i18n";
import {
  setLandscapeOrientationLock,
  useAppSettings,
  useNativeDeviceViewport,
} from "@/lib/settings";
import type { AppSettings, Theme, UiStyle } from "@/lib/settings";
import {
  DEFAULT_CUSTOM_ACCENT,
  DEFAULT_CUSTOM_BG,
  normalizeHex,
} from "@/lib/theme/customColors";

const THEME_OPTIONS: {
  value: Theme;
  label: string;
  paper: string;
  accent: string;
}[] = [
  { value: "gold", label: "ذهب وورق", paper: "#FAF7F2", accent: "#C88A2E" },
  { value: "crimson", label: "قرمزي دافئ", paper: "#FAF7F2", accent: "#C81E4C" },
  { value: "blue", label: "أزرق كوميكس", paper: "#F8FAFC", accent: "#2563EB" },
  { value: "dark", label: "ليلي هادئ", paper: "#141312", accent: "#D99B38" },
  { value: "obsidian", label: "أوبسيديان وذهب", paper: "#141210", accent: "#C9A063" },
];

const UI_STYLE_OPTIONS: {
  value: UiStyle;
  label: string;
  hint: string;
  icon: typeof Sparkles;
}[] = [
  {
    value: "soft",
    label: "عادي ناعم",
    hint: "حواف دائرية، إطارات رفيعة وظل هادئ",
    icon: Sparkles,
  },
  {
    value: "comic",
    label: "ورقي / كوميكس",
    hint: "زوايا حادة، حدود حبر وظل ورقي",
    icon: Layers,
  },
];

function HexColorControl({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  // React's "adjust state on prop change" pattern keeps the text input in sync
  // with the swatch and preset reset without an effect or a remount.
  const [draft, setDraft] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setDraft(value);
  }

  const normalizedDraft = normalizeHex(draft, "");
  const invalid = draft.trim() !== "" && !normalizedDraft;

  return (
    <div className="min-w-0">
      <label
        htmlFor={`${id}-hex`}
        className="block text-[11.5px] font-bold text-muted"
      >
        {label}
      </label>
      <p className="mt-0.5 text-[10.5px] leading-snug text-muted">{hint}</p>
      <div className="mt-2 flex min-w-0 items-center gap-2">
        <input
          id={`${id}-picker`}
          type="color"
          aria-label={label}
          value={normalizeHex(value, "#000000")}
          onChange={(event) => {
            const next = normalizeHex(event.target.value, value);
            setDraft(next);
            onChange(next);
          }}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-ink/20 bg-transparent p-0.5"
        />
        <input
          id={`${id}-hex`}
          type="text"
          dir="ltr"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={7}
          value={draft}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            // Apply only a full 6-digit hex while typing; #abc applies on blur.
            if (/^#?[0-9a-fA-F]{6}$/.test(raw.trim())) {
              onChange(normalizeHex(raw, value));
            }
          }}
          onBlur={() => {
            const next = normalizeHex(draft, "");
            setDraft(next || value);
            if (next && next !== value) onChange(next);
          }}
          className={
            "h-9 min-w-0 flex-1 rounded-xl border bg-surface px-2.5 font-mono text-[12px] font-bold text-ink outline-none transition-colors " +
            (invalid
              ? "border-danger focus:border-danger"
              : "border-ink/15 focus:border-accent")
          }
        />
      </div>
      {invalid ? (
        <p className="mt-1 text-[10.5px] font-bold text-danger">
          أدخل لوناً صحيحاً مثل #C9A063
        </p>
      ) : null}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-ink/10 bg-surface p-4">
      <h2 className="mb-3 font-manga text-[17px] leading-tight">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className={
        disabled
          ? "pill-group pointer-events-none opacity-45"
          : "pill-group"
      }
      aria-disabled={disabled || undefined}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          disabled={disabled}
          onClick={() => onChange(opt.value)}
          aria-pressed={value === opt.value}
          className="pill-item"
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-ink/10 bg-paper-2/60 px-3 py-2.5 text-right text-[13px] font-bold"
    >
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {hint ? (
          <span className="mt-0.5 block text-[11px] font-normal leading-snug text-muted">
            {hint}
          </span>
        ) : null}
      </span>
      <span
        className={
          "inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/15 p-0.5 transition-colors " +
          (checked ? "bg-accent" : "bg-surface")
        }
      >
        <span
          className={
            "h-5 w-5 rounded-full bg-paper shadow transition-transform " +
            (checked ? "-translate-x-5" : "translate-x-0")
          }
        />
      </span>
    </button>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { settings, update, reset } = useAppSettings();
  const nativeViewport = useNativeDeviceViewport();
  const [confirmReset, setConfirmReset] = useState(false);

  const effectiveViewport =
    settings.viewportMode === "mobile" || settings.viewportMode === "desktop"
      ? settings.viewportMode
      : nativeViewport;

  const customActive = settings.theme === "custom";
  const customBgPreview = normalizeHex(settings.customBg, DEFAULT_CUSTOM_BG);
  const customAccentPreview = normalizeHex(
    settings.customAccent,
    DEFAULT_CUSTOM_ACCENT,
  );

  function back() {
    router.push("/");
  }

  return (
    <div className="min-h-dvh" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper">
        <div className="workspace-container mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/" aria-label="Origin" className="shrink-0">
              <Brand withTagline={false} />
            </Link>
            <AgentEntryButton />
          </div>
          <button
            type="button"
            onClick={back}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink/15 px-2.5 text-[11.5px] font-bold hover:border-ink/35"
          >
            {t("common.back")}
            <ArrowLeft className="h-3 w-3" />
          </button>
        </div>
      </header>

      <main className="workspace-container animate-fade-up mx-auto max-w-3xl space-y-4 px-3 pb-24 pt-4 sm:px-4 sm:pt-6">
        <h1 className="font-manga text-[26px] leading-tight">الإعدادات</h1>

        {/* 1. مظهر التطبيق */}
        <Card title="مظهر التطبيق">
          <div>
            <p className="mb-2 text-[11.5px] font-bold text-muted">ألوان التطبيق</p>
            <div className="settings-theme-grid grid grid-cols-2 gap-2 sm:grid-cols-5">
              {THEME_OPTIONS.map((item) => {
                const active = settings.theme === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => update({ theme: item.value })}
                    aria-pressed={active}
                    className={
                      "flex min-w-0 flex-col items-center gap-2 rounded-xl border p-2.5 text-[11.5px] font-bold transition-colors sm:p-3 sm:text-[12px] " +
                      (active
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-ink/15 bg-paper-2/40 text-ink hover:border-ink/40")
                    }
                  >
                    <span
                      className="flex h-6 w-11 shrink-0 overflow-hidden rounded-full border border-ink/25 shadow-sm"
                      aria-hidden
                    >
                      <span className="h-full w-1/2" style={{ backgroundColor: item.paper }} />
                      <span className="h-full w-1/2" style={{ backgroundColor: item.accent }} />
                    </span>
                    <span className="text-center leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom dual colors: background + accent with live preview */}
            <div
              className={
                "mt-2 rounded-2xl border p-3 transition-colors sm:p-3.5 " +
                (customActive
                  ? "border-accent bg-accent/8"
                  : "border-ink/15 bg-paper-2/40")
              }
            >
              <button
                type="button"
                onClick={() => update({ theme: "custom" })}
                aria-pressed={customActive}
                className="flex w-full min-w-0 items-center justify-between gap-3 text-right"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-6 w-11 shrink-0 overflow-hidden rounded-full border border-ink/25 shadow-sm"
                    aria-hidden
                  >
                    <span
                      className="h-full w-1/2"
                      style={{ backgroundColor: customBgPreview }}
                    />
                    <span
                      className="h-full w-1/2"
                      style={{ backgroundColor: customAccentPreview }}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-bold text-ink">
                      مخصص
                    </span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">
                      اختر لون الخلفية ولون الأزرار والإبراز بنفسك
                    </span>
                  </span>
                </span>
                <span
                  className={
                    "inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-[10.5px] font-bold transition-colors " +
                    (customActive
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 text-muted")
                  }
                >
                  {customActive ? "مفعّل" : "تفعيل"}
                </span>
              </button>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <HexColorControl
                  id="custom-bg"
                  label="لون الخلفية (--bg)"
                  hint="لون الصفحة والورق في كل أنحاء التطبيق"
                  value={customBgPreview}
                  onChange={(hex) =>
                    update({ theme: "custom", customBg: hex })
                  }
                />
                <HexColorControl
                  id="custom-accent"
                  label="لون الأزرار والإبراز (--accent)"
                  hint="الأزرار والروابط والعناصر المميزة"
                  value={customAccentPreview}
                  onChange={(hex) =>
                    update({ theme: "custom", customAccent: hex })
                  }
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10.5px] leading-snug text-muted">
                  يُحسب تباين النصوص والأسطح تلقائياً من اللونين.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    update({
                      theme: "custom",
                      customBg: DEFAULT_CUSTOM_BG,
                      customAccent: DEFAULT_CUSTOM_ACCENT,
                    });
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-[11px] font-bold text-ink transition-colors hover:border-ink/40"
                >
                  <RotateCcw className="h-3 w-3" />
                  استعادة اللونين الافتراضيين
                </button>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11.5px] font-bold text-muted">شكل الواجهة</p>
            <div className="grid grid-cols-2 gap-2">
              {UI_STYLE_OPTIONS.map((item) => {
                const Icon = item.icon;
                const active = settings.uiStyle === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => update({ uiStyle: item.value })}
                    aria-pressed={active}
                    className={
                      "flex flex-col items-start gap-1 rounded-xl border p-3 text-right transition-colors " +
                      (active
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-ink/15 bg-paper-2/40 text-ink hover:border-ink/40")
                    }
                  >
                    <span className="flex items-center gap-1.5 text-[12.5px] font-bold">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={
                        "text-[11px] leading-snug " +
                        (active ? "opacity-90" : "text-muted")
                      }
                    >
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11.5px] font-bold text-muted">
              نوع الأنيميشن
            </p>
            <Segmented
              value={settings.motionType}
              disabled={settings.motionStrength === "none"}
              options={[
                { value: "slide", label: "انزلاق" },
                { value: "fade", label: "تلاشي" },
                { value: "zoom", label: "تكبير ناعم" },
                { value: "spring", label: "ارتداد" },
              ]}
              onChange={(v) =>
                update({ motionType: v as AppSettings["motionType"] })
              }
            />
          </div>

          <div>
            <p className="mb-1.5 text-[11.5px] font-bold text-muted">
              قوة الأنيميشن
            </p>
            <Segmented
              value={settings.motionStrength}
              options={[
                { value: "none", label: "بدون" },
                { value: "medium", label: "متوسط" },
                { value: "extra", label: "إكسترا" },
              ]}
              onChange={(v) =>
                update({ motionStrength: v as AppSettings["motionStrength"] })
              }
            />
          </div>
        </Card>

        {/* 2. العرض والشاشة */}
        <Card title="العرض والشاشة">
          <Toggle
            label="وضع الدوران (توسيع العرض)"
            hint="يوسّع مساحة الكتابة والشاشة عند تدوير الهاتف بالعرض"
            checked={settings.wideLandscape}
            onChange={async (v) => {
              update({ wideLandscape: v });
              await setLandscapeOrientationLock(v);
            }}
          />

          <div>
            <p className="mb-1.5 text-[11.5px] font-bold text-muted">
              منظور العرض
            </p>
            <Segmented
              value={effectiveViewport}
              options={[
                { value: "mobile", label: "تليفون" },
                { value: "desktop", label: "ديسك توب" },
              ]}
              onChange={(v) =>
                update({ viewportMode: v as "mobile" | "desktop" })
              }
            />
          </div>
        </Card>

        {/* 3. القراءة والمانجا */}
        <Card title="القراءة والمانجا">
          <Toggle
            label="إظهار فقاعات الكلام تلقائياً"
            checked={settings.mangaAutoBubbles}
            onChange={(v) => update({ mangaAutoBubbles: v })}
          />
        </Card>

        {/* 4. الذكاء الاصطناعي */}
        <Card title="الذكاء الاصطناعي">
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">
              طول الإكمال الافتراضي
            </p>
            <Segmented
              value={settings.aiLength}
              options={[
                { value: "short", label: "مختصر" },
                { value: "balanced", label: "متوازن" },
                { value: "detailed", label: "مفصل" },
              ]}
              onChange={(v) => update({ aiLength: v as AppSettings["aiLength"] })}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">
              أسلوب لعب الأدوار
            </p>
            <Segmented
              value={settings.roleplayStyle}
              options={[
                { value: "cinematic", label: "سينمائي مكثف" },
                { value: "descriptive", label: "وصفي هادئ" },
              ]}
              onChange={(v) =>
                update({ roleplayStyle: v as AppSettings["roleplayStyle"] })
              }
            />
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">
              لغة الذكاء الاصطناعي الافتراضية
            </p>
            <Segmented
              value={settings.aiLanguage}
              options={[
                { value: "fusha", label: "عربي فصيح" },
                { value: "simple", label: "عربي بسيط" },
                { value: "english", label: "إنجليزي" },
              ]}
              onChange={(v) =>
                update({ aiLanguage: v as AppSettings["aiLanguage"] })
              }
            />
          </div>
        </Card>

        {/* 5. تخصيص الواجهة */}
        <Card title="تخصيص الواجهة">
          <Toggle
            label="إظهار بطاقة «شرارة اليوم» في لوحة التحكم"
            checked={settings.showDailySpark}
            onChange={(v) => update({ showDailySpark: v })}
          />
          <Toggle
            label="إظهار شارة الحصة العائمة في صفحات الاستوديو"
            checked={settings.showQuotaPill}
            onChange={(v) => update({ showQuotaPill: v })}
          />
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-[12px] font-bold text-ink hover:border-ink/40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            استعادة الإعدادات الافتراضية
          </button>
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  reset();
                  setLandscapeOrientationLock(false);
                  setConfirmReset(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-[12px] font-bold text-accent-fg"
              >
                <Check className="h-3.5 w-3.5" />
                تأكيد
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-full border border-ink/15 px-3 py-1.5 text-[12px] font-bold text-muted hover:text-ink"
              >
                إلغاء
              </button>
            </div>
          ) : null}
        </Card>

        {/* 6. حول Origin */}
        <Card title="حول Origin">
          <div className="flex items-center justify-between">
            <span className="font-manga text-[18px]">Origin</span>
            <span className="rounded-full border border-ink/15 px-2.5 py-0.5 text-[11px] font-bold text-muted">
              v1.0
            </span>
          </div>
          <Link
            href="/about"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[13px] font-bold text-accent-fg transition-opacity hover:opacity-90"
          >
            <span>عن Origin ومستقبله</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </main>
    </div>
  );
}
