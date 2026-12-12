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
import { t } from "@/lib/i18n";
import { useAppSettings } from "@/lib/settings";
import type { AppSettings, Theme, UiStyle } from "@/lib/settings";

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
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="pill-group">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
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
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-ink/10 bg-paper-2/60 px-3 py-2.5 text-[13px] font-bold"
    >
      <span>{label}</span>
      <span
        className={
          "inline-flex h-6 w-11 items-center rounded-full border border-ink/15 p-0.5 transition-colors " +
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
  const [confirmReset, setConfirmReset] = useState(false);

  function back() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  }

  return (
    <div className="min-h-dvh" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 sm:px-4">
          <Link href="/" aria-label="Origin" className="shrink-0">
            <Brand withTagline={false} />
          </Link>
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

      <main className="mx-auto max-w-3xl space-y-4 px-3 pb-24 pt-4 sm:px-4 sm:pt-6">
        <h1 className="font-manga text-[26px] leading-tight">الإعدادات</h1>

        {/* 1. مظهر التطبيق */}
        <Card title="مظهر التطبيق">
          <div>
            <p className="mb-2 text-[11.5px] font-bold text-muted">ألوان التطبيق</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEME_OPTIONS.map((item) => {
                const active = settings.theme === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => update({ theme: item.value })}
                    aria-pressed={active}
                    className={
                      "flex flex-col items-center gap-2 rounded-xl border p-3 text-[12px] font-bold transition-colors " +
                      (active
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-ink/15 bg-paper-2/40 text-ink hover:border-ink/40")
                    }
                  >
                    <span
                      className="flex h-6 w-11 overflow-hidden rounded-full border border-ink/25 shadow-sm"
                      aria-hidden
                    >
                      <span className="h-full w-1/2" style={{ backgroundColor: item.paper }} />
                      <span className="h-full w-1/2" style={{ backgroundColor: item.accent }} />
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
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

          <Toggle
            label="تقليل الحركة"
            checked={settings.reduceMotion}
            onChange={(v) => update({ reduceMotion: v })}
          />
        </Card>

        {/* 2. الدفتر والكتابة */}
        <Card title="الدفتر والكتابة">
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">
              خط الدفتر الافتراضي
            </p>
            <Segmented
              value={settings.notebookFont}
              options={[
                { value: "modern", label: "مودرن" },
                { value: "literary", label: "أدبي" },
                { value: "ruqaa", label: "رقعة" },
                { value: "manga", label: "مانجا" },
                { value: "plex", label: "Plex" },
              ]}
              onChange={(v) => update({ notebookFont: v as AppSettings["notebookFont"] })}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">حجم الخط</p>
            <Segmented
              value={settings.notebookFontSize}
              options={[
                { value: "small", label: "صغير" },
                { value: "normal", label: "عادي" },
                { value: "large", label: "كبير" },
              ]}
              onChange={(v) =>
                update({ notebookFontSize: v as AppSettings["notebookFontSize"] })
              }
            />
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">تباعد الأسطر</p>
            <Segmented
              value={settings.notebookLineSpacing}
              options={[
                { value: "compact", label: "مضغوط" },
                { value: "comfortable", label: "مريح" },
              ]}
              onChange={(v) =>
                update({ notebookLineSpacing: v as AppSettings["notebookLineSpacing"] })
              }
            />
          </div>
          <Toggle
            label="خطوط مسطرة"
            checked={settings.notebookRuledLines}
            onChange={(v) => update({ notebookRuledLines: v })}
          />
          <Toggle
            label="حفظ تلقائي"
            checked={settings.notebookAutosave}
            onChange={(v) => update({ notebookAutosave: v })}
          />
        </Card>

        {/* 3. القراءة والمانجا */}
        <Card title="القراءة والمانجا">
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-muted">
              وضع قارئ المانجا الافتراضي
            </p>
            <Segmented
              value={settings.mangaReaderMode}
              options={[
                { value: "vertical", label: "عمودي" },
                { value: "page", label: "صفحة بصفحة" },
              ]}
              onChange={(v) =>
                update({ mangaReaderMode: v as AppSettings["mangaReaderMode"] })
              }
            />
          </div>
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

        {/* 6. عن التطبيق */}
        <Card title="عن التطبيق">
          <div className="flex items-center justify-between">
            <span className="font-manga text-[18px]">Origin</span>
            <span className="rounded-full border border-ink/15 px-2.5 py-0.5 text-[11px] font-bold text-muted">
              v1.0
            </span>
          </div>
        </Card>
      </main>
    </div>
  );
}
