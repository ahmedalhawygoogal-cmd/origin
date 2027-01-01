"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  Layers,
  Loader2,
  LogOut,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  setLandscapeOrientationLock,
  useAppSettings,
  useNativeDeviceViewport,
} from "@/lib/settings";
import type { AppSettings, Theme, UiStyle } from "@/lib/settings";
import { useModeEntrancesEnabled } from "@/lib/mode-entrances-pref";
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import { useStudio } from "@/lib/data";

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
  disabled = false,
  role,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
  role?: "switch";
}) {
  const ariaState =
    role === "switch"
      ? { role: "switch" as const, "aria-checked": checked }
      : { "aria-pressed": checked };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      {...ariaState}
      className={
        "flex w-full items-center justify-between gap-3 rounded-xl border border-ink/10 bg-paper-2/60 px-3 py-2.5 text-right text-[13px] font-bold outline-none transition-opacity focus:outline-none focus-visible:outline-none " +
        (disabled ? "cursor-not-allowed opacity-45" : "")
      }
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
  const [modeEntrancesEnabled, setModeEntrancesEnabled] = useModeEntrancesEnabled();
  const nativeViewport = useNativeDeviceViewport();
  const [confirmReset, setConfirmReset] = useState(false);
  const { db, hydrated, actions } = useStudio();
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const { buildFullBackup, downloadJson, fullBackupFilename } =
        await import("@/lib/export/backup");
      const sources = db.projects.map((project) => ({
        project,
        characters: db.characters.filter((c) => c.project_id === project.id),
        scenes: db.scenes.filter((s) => s.project_id === project.id),
        canonProposals: db.canonProposals.filter(
          (p) => p.project_id === project.id,
        ),
        sceneProposals: db.sceneProposals.filter(
          (p) => p.project_id === project.id,
        ),
        roleplaySessions: db.roleplaySessions.filter(
          (r) => r.project_id === project.id,
        ),
        images: db.images.filter((i) => i.project_id === project.id),
      }));
      downloadJson(fullBackupFilename(), buildFullBackup(sources));
      setExportDone(true);
      window.setTimeout(() => setExportDone(false), 2200);
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setImporting(true);
    setImportNotice(null);
    try {
      const { parseBackup } = await import("@/lib/export/backup");
      const text = await file.text();
      const result = parseBackup(text);
      if (!result.ok) {
        setImportNotice({ kind: "error", text: result.error });
        return;
      }
      const ids = actions.importAllBackup(result.backup);
      setImportNotice({
        kind: "success",
        text:
          ids.length === 0
            ? "لا توجد عوالم في النسخة الاحتياطية."
            : ids.length === 1
              ? "تم استيراد عالم واحد كنسخة جديدة."
              : `تم استيراد ${ids.length} عوالم كنسخ جديدة.`,
      });
    } catch {
      setImportNotice({ kind: "error", text: "تعذّر قراءة الملف." });
    } finally {
      setImporting(false);
    }
  };

  const effectiveViewport =
    settings.viewportMode === "mobile" || settings.viewportMode === "desktop"
      ? settings.viewportMode
      : nativeViewport;

  function back() {
    router.push("/");
  }

  return (
    <div className="min-h-dvh" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
        <div className="workspace-container mx-auto flex h-14 max-w-3xl items-center gap-1 px-2 sm:px-4">
          <button
            type="button"
            onClick={back}
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </button>
          <h1 className="truncate font-manga text-[20px] leading-tight text-ink">
            الإعدادات
          </h1>
        </div>
      </header>

      <main className="workspace-container animate-fade-up mx-auto max-w-3xl space-y-4 px-3 pb-24 pt-5 sm:px-4 sm:pt-6">

        {/* 1. مظهر التطبيق */}
        <Card title="مظهر التطبيق">
          <div>
            <p className="mb-2 text-[11.5px] font-bold text-muted">ألوان التطبيق</p>
            <div className="settings-theme-grid grid grid-cols-2 gap-2 sm:grid-cols-4">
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
            role="switch"
            label="دخوليات تبديل الأوضاع"
            hint="عرض الحركة السينمائية عند التبديل بين أوضاع الوكيل في /agent"
            checked={modeEntrancesEnabled}
            onChange={setModeEntrancesEnabled}
          />
          <Toggle
            label="إظهار جيب الذكاء الاصطناعي"
            hint="يعرض أو يخفي زر AI العائم في صفحات التطبيق"
            checked={settings.showAiPocket}
            onChange={(v) => update({ showAiPocket: v })}
          />
          <Toggle
            label="تحريك جيب الذكاء الاصطناعي"
            hint="اسحب الزر العائم باللمس أو الماوس إلى أي مكان على الشاشة"
            checked={settings.movableAiPocket}
            disabled={!settings.showAiPocket}
            onChange={(v) => update({ movableAiPocket: v })}
          />
          {settings.aiPocketPosition ? (
            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => update({ aiPocketPosition: null })}
                className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-[11.5px] font-bold text-muted outline-none transition-colors hover:border-ink/40 hover:text-ink focus:outline-none focus-visible:outline-none"
              >
                <RotateCcw className="h-3 w-3 shrink-0" />
                إعادة للموضع الافتراضي
              </button>
            </div>
          ) : null}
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
                  setModeEntrancesEnabled(true);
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

        {/* 6. الحساب */}
        {usesSupabase ? (
          <Card title="الحساب">
            <button
              type="button"
              onClick={async () => {
                await actions.signOut();
                router.push("/auth");
                router.refresh();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 px-3.5 py-2 text-[12.5px] font-bold text-danger outline-none transition-colors hover:bg-danger/5 focus:outline-none focus-visible:outline-none"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>{t("auth.signout")}</span>
            </button>
          </Card>
        ) : null}

        {/* 7. النسخة الاحتياطية للتطبيق */}
        <Card title="النسخة الاحتياطية للتطبيق">
          <p className="text-[12px] leading-relaxed text-muted">
            صدّر كل عوالمك في ملف JSON واحد، أو استعد نسخة احتياطية كنسخ جديدة.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={exporting || !hydrated}
              onClick={handleExportAll}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper-2/40 px-3.5 py-2 text-[12.5px] font-bold text-ink outline-none transition-colors hover:border-ink/40 focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>تصدير كل العوالم (JSON)</span>
            </button>
            <button
              type="button"
              disabled={importing || !hydrated}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper-2/40 px-3.5 py-2 text-[12.5px] font-bold text-ink outline-none transition-colors hover:border-ink/40 focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              {importing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>
                {importing
                  ? "جارٍ الاستيراد…"
                  : "استيراد نسخة احتياطية (JSON)"}
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
          {exportDone ? (
            <p className="text-[11.5px] font-bold text-success">
              تم تنزيل النسخة الاحتياطية (JSON).
            </p>
          ) : null}
          {importNotice ? (
            <p
              role={importNotice.kind === "error" ? "alert" : "status"}
              className={
                importNotice.kind === "error"
                  ? "text-[11.5px] font-bold text-danger"
                  : "text-[11.5px] font-bold text-success"
              }
            >
              {importNotice.text}
            </p>
          ) : null}
        </Card>

        {/* 8. حول Origin */}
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
