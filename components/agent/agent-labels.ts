import type { AgentCardStatus, AgentMode, AgentToolName } from "@/lib/ai/agent/types";

export const QUICK_MODE_OPTIONS: {
  value: AgentMode | null;
  label: string;
  hint: string;
}[] = [
  { value: null, label: "حر", hint: "حوار إبداعي مفتوح مع الوكيل" },
  { value: "plot_audit", label: "كاشف الثغرات", hint: "فحص التناقضات والخط الزمني" },
  { value: "antagonist_move", label: "خطوة الخصم", hint: "التفكير بعقل الخصم التالي" },
  { value: "what_if", label: "ماذا لو؟", hint: "تتبع أثر تغيير افتراضي في القصة" },
  { value: "first_reader", label: "نظرة القارئ", hint: "تقييم الوضوح والتشويق لقارئ جديد" },
  { value: "manga_director", label: "مخرج المانجا", hint: "توجيه بصري للبانلات والزوايا" },
];

export const TOOL_ARABIC_LABEL: Record<AgentToolName, string> = {
  read_bible: "قراءة الكتاب المقدس",
  list_characters: "مراجعة الشخصيات",
  read_scene: "قراءة المشهد",
  timeline_secrets: "فحص الخط الزمني والأسرار",
  create_scene: "إنشاء مشهد جديد",
  update_scene: "تعديل مشهد",
  upsert_character: "إضافة أو تحديث شخصية",
  upsert_world_rule: "تحديث قاعدة عالم",
  create_world: "إنشاء عالم جديد",
  upsert_secret: "إضافة أو تحديث سر قصصي",
};

export const STEP_ARABIC_LABEL: Record<string, string> = {
  read_bible: "قراءة الكتاب المقدس",
  list_characters: "مراجعة الشخصيات",
  read_scene: "قراءة المشهد",
  timeline_secrets: "فحص الخط الزمني والأسرار",
  create_scene: "إعداد بطاقة مشهد جديد",
  update_scene: "إعداد بطاقة تعديل مشهد",
  upsert_character: "إعداد بطاقة شخصية",
  upsert_world_rule: "إعداد بطاقة قانون عالم",
  create_world: "إعداد بطاقة عالم جديد",
  upsert_secret: "إعداد بطاقة سر قصصي",
};

export const CARD_STATUS_META: Record<
  AgentCardStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "قيد الانتظار",
    className:
      "border-[#C58B2A] bg-[#C58B2A]/15 text-[#7A510D] [html[data-theme='dark']_&]:text-[#F2C374]",
  },
  applied: {
    label: "تم التنفيذ",
    className:
      "border-[#15803D] bg-[#15803D]/12 text-[#166534] [html[data-theme='dark']_&]:text-[#86EFAC]",
  },
  rejected: {
    label: "مرفوض",
    className:
      "border-[#1C1B18]/35 bg-[#1C1B18]/8 text-[#4A473F] [html[data-theme='dark']_&]:border-ink/30 [html[data-theme='dark']_&]:bg-surface-3 [html[data-theme='dark']_&]:text-muted",
  },
  failed: {
    label: "فشل",
    className:
      "border-[#B91C1C] bg-[#B91C1C]/12 text-[#991B1B] [html[data-theme='dark']_&]:text-[#FCA5A5]",
  },
};

export function formatAgentError(code: string, fallback?: string): string {
  switch (code) {
    case "unauthenticated":
      return "يجب تسجيل الدخول أولاً لاستخدام الوكيل الإبداعي.";
    case "quota":
      return "وصلت للحد اليومي لرسائل الذكاء الاصطناعي.";
    case "rate_limit":
      return "الطلبات سريعة جداً الآن، انتظر لحظة ثم أعد المحاولة.";
    case "no_provider":
      return "لا يوجد مزوّد ذكاء اصطناعي مُفعّل حالياً على الخادم.";
    case "timeout":
      return "استغرق الوكيل وقتاً أطول من المعتاد، حاول مرة أخرى.";
    case "not_found":
      return "تعذّر العثور على المحادثة أو العالم المطلوب.";
    case "bad_request":
      return fallback || "تعذّر قبول الطلب، تأكد من صحة الرسالة.";
    default:
      return fallback || "حدث خطأ أثناء الاتصال بالوكيل، حاول مرة أخرى.";
  }
}

export function formatStepLabel(
  step: { kind: string; label: string; tool?: AgentToolName },
): string {
  if (step.tool && STEP_ARABIC_LABEL[step.tool]) {
    return STEP_ARABIC_LABEL[step.tool];
  }
  if (step.kind === "thinking") return "يفكّر الوكيل في الخطوة التالية…";
  if (step.kind === "writing") return "يصوغ الرد…";
  if (step.kind === "done") return "اكتمل التحليل";
  return step.label;
}
