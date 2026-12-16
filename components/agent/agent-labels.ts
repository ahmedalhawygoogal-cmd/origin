import {
  Clapperboard,
  Eye,
  GitBranch,
  ScanSearch,
  Sparkles,
  Swords,
  type LucideIcon,
} from "lucide-react";
import type { AgentCardStatus, AgentMode, AgentToolName } from "@/lib/ai/agent/types";

export interface AgentModeStarter {
  label: string;
  prompt: string;
  icon: LucideIcon;
}

export interface AgentModeOption {
  value: AgentMode;
  label: string;
  hint: string;
  icon: LucideIcon;
  accentText: string;
  accentBorder: string;
  accentSoft: string;
  accentGradient: string;
  iconText: string;
  chipActive: string;
  badge: string;
  iconTile: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  roleSummary: string;
  placeholder: string;
  quickActionLabel: string;
  quickActionPrompt: string;
  starters: AgentModeStarter[];
}

export const QUICK_MODE_OPTIONS: AgentModeOption[] = [
  {
    value: "free",
    label: "حر",
    hint: "حوار إبداعي مفتوح مع الوكيل",
    icon: Sparkles,
    accentText: "text-[#B57F24] [html[data-theme='dark']_&]:text-[#F2C374]",
    accentBorder: "border-[#C58B2A]/50",
    accentSoft: "bg-[#F5E6C4]/70 [html[data-theme='dark']_&]:bg-[#C58B2A]/15",
    accentGradient: "from-[#F4DC9A] to-[#DFB253]",
    iconText: "text-[#1C1B18]",
    chipActive:
      "border-[#C58B2A]/60 bg-gradient-to-b from-[#F1D58B] to-[#DFB659] text-[#1C1B18] shadow-[0_1px_4px_rgba(197,139,42,0.22)]",
    badge:
      "border-[#C58B2A]/35 bg-[#F5E6C4] text-[#7A510D] [html[data-theme='dark']_&]:border-[#C58B2A]/40 [html[data-theme='dark']_&]:bg-[#C58B2A]/20 [html[data-theme='dark']_&]:text-[#F2C374]",
    iconTile:
      "bg-gradient-to-b from-[#F4DC9A] to-[#DFB253] text-[#1C1B18]",
    welcomeTitle: "مرحباً بك في الوكيل الإبداعي",
    welcomeSubtitle: "عصف ذهني وبناء عوالم وتطوير قصة.",
    roleSummary:
      "شريكك الإبداعي المفتوح للعصف الذهني وبناء العوالم وتطوير القصة.",
    placeholder: "تحدث مع الوكيل لبناء عالم أو تطوير فكرة قصة…",
    quickActionLabel: "اقترح فكرة الآن",
    quickActionPrompt:
      "اقترح لي فكرة قصة مانجا جديدة مع صراع مركزي وسرّ كبير ينكشف تدريجياً.",
    starters: [],
  },
  {
    value: "gap_detector",
    label: "كاشف الثغرات",
    hint: "فحص التناقضات والخط الزمني",
    icon: ScanSearch,
    accentText: "text-[#B91C1C] [html[data-theme='dark']_&]:text-[#FCA5A5]",
    accentBorder: "border-[#B91C1C]/45",
    accentSoft: "bg-[#FEE2E2]/70 [html[data-theme='dark']_&]:bg-[#B91C1C]/15",
    accentGradient: "from-[#F87171] to-[#DC2626]",
    iconText: "text-white",
    chipActive:
      "border-[#B91C1C]/60 bg-gradient-to-b from-[#F87171] to-[#DC2626] text-white shadow-[0_1px_4px_rgba(185,28,28,0.25)]",
    badge:
      "border-[#B91C1C]/35 bg-[#FEE2E2] text-[#991B1B] [html[data-theme='dark']_&]:border-[#B91C1C]/40 [html[data-theme='dark']_&]:bg-[#B91C1C]/20 [html[data-theme='dark']_&]:text-[#FCA5A5]",
    iconTile:
      "bg-gradient-to-b from-[#F87171] to-[#DC2626] text-white",
    welcomeTitle: "مختبر كشف الثغرات",
    welcomeSubtitle: "تدقيق صارم للتناقضات والخط الزمني.",
    roleSummary:
      "مدقّق صارم للتناقضات والثغرات المنطقية في العالم والخط الزمني والأسرار.",
    placeholder: "اكتب مشهداً أو فكرة أو سؤالاً لفحص الثغرات والتناقضات…",
    quickActionLabel: "فحص القصة الآن",
    quickActionPrompt:
      "افحص القصة الحالية كاملة: اقرأ الكتاب المقدس والشخصيات والمشاهد والخط الزمني والأسرار، ثم اكشف الثغرات والتناقضات والنواقص والحلول المقترحة.",
    starters: [
      {
        label: "فحص شامل للقصة",
        prompt:
          "افحص الكتاب المقدس والشخصيات والمشاهد والخط الزمني والأسرار وابحث عن كل الثغرات والتناقضات.",
        icon: ScanSearch,
      },
      {
        label: "تناقض في الخط الزمني",
        prompt:
          "راجع الخط الزمني والأسرار واكتشف أي تعارض في ترتيب الأحداث أو كشف الأسرار.",
        icon: ScanSearch,
      },
      {
        label: "ثغرة في قوانين العالم",
        prompt:
          "راجع قوانين العالم في الكتاب المقدس واكتشف القواعد التي تُخترق أو غير المبررة.",
        icon: ScanSearch,
      },
    ],
  },
  {
    value: "opponent_move",
    label: "خطوة الخصم",
    hint: "التفكير بعقل الخصم التالي",
    icon: Swords,
    accentText: "text-[#6D28D9] [html[data-theme='dark']_&]:text-[#C4B5FD]",
    accentBorder: "border-[#7C3AED]/45",
    accentSoft: "bg-[#EDE9FE]/80 [html[data-theme='dark']_&]:bg-[#7C3AED]/15",
    accentGradient: "from-[#A78BFA] to-[#7C3AED]",
    iconText: "text-white",
    chipActive:
      "border-[#7C3AED]/60 bg-gradient-to-b from-[#A78BFA] to-[#7C3AED] text-white shadow-[0_1px_4px_rgba(124,58,237,0.25)]",
    badge:
      "border-[#7C3AED]/35 bg-[#EDE9FE] text-[#5B21B6] [html[data-theme='dark']_&]:border-[#7C3AED]/40 [html[data-theme='dark']_&]:bg-[#7C3AED]/20 [html[data-theme='dark']_&]:text-[#C4B5FD]",
    iconTile:
      "bg-gradient-to-b from-[#A78BFA] to-[#7C3AED] text-white",
    welcomeTitle: "غرفة تخطيط الخصم",
    welcomeSubtitle: "تفكير بعقل الخصم: قراءة، حركة، محاصرة.",
    roleSummary:
      "يفكّر بعقل الخصم فقط: قراءة الموقف، أذكى حركة مضادة، وكيف يحاصر البطل.",
    placeholder: "صف الموقف أو اسأل: ما حركة الخصم التالية؟",
    quickActionLabel: "حرّك الخصم الآن",
    quickActionPrompt:
      "بصفتك الخصم الرئيسي، اقرأ الموقف الحالي وحدد أذكى حركة مضادة وكيف تحاصر البطل.",
    starters: [
      {
        label: "حركة الخصم التالية",
        prompt:
          "بصفتك الخصم الرئيسي، ما أذكى حركة تالية بناءً على حقائقه وأهدافه وأسراره؟",
        icon: Swords,
      },
      {
        label: "كيف يحاصر البطل؟",
        prompt:
          "ضع خطة من منظور الخصم لمحاصرة البطل واستغلال نقطة ضعفه دون أن يعرف.",
        icon: Swords,
      },
      {
        label: "قراءة الخصم للموقف",
        prompt:
          "حلّل الموقف الحالي بعين الخصم: ماذا يعرف؟ وماذا يظن؟ وما فرصته الآن؟",
        icon: Swords,
      },
    ],
  },
  {
    value: "what_if",
    label: "ماذا لو؟",
    hint: "تتبع أثر تغيير افتراضي في القصة",
    icon: GitBranch,
    accentText: "text-[#0F766E] [html[data-theme='dark']_&]:text-[#5EEAD4]",
    accentBorder: "border-[#0D9488]/45",
    accentSoft: "bg-[#CCFBF1]/80 [html[data-theme='dark']_&]:bg-[#0D9488]/15",
    accentGradient: "from-[#2DD4BF] to-[#0D9488]",
    iconText: "text-white",
    chipActive:
      "border-[#0D9488]/60 bg-gradient-to-b from-[#2DD4BF] to-[#0D9488] text-white shadow-[0_1px_4px_rgba(13,148,136,0.25)]",
    badge:
      "border-[#0D9488]/35 bg-[#CCFBF1] text-[#115E59] [html[data-theme='dark']_&]:border-[#0D9488]/40 [html[data-theme='dark']_&]:bg-[#0D9488]/20 [html[data-theme='dark']_&]:text-[#5EEAD4]",
    iconTile:
      "bg-gradient-to-b from-[#2DD4BF] to-[#0D9488] text-white",
    welcomeTitle: "مختبر المسارات البديلة",
    welcomeSubtitle: "فرضية واحدة و3 مسارات بديلة متباينة.",
    roleSummary:
      "يحوّل فرضيتك إلى 3 مسارات بديلة متباينة مع نتائجها على الشخصيات والأسرار.",
    placeholder: "اكتب فرضيتك: ماذا لو تغيّر حدث أو قرار في القصة؟",
    quickActionLabel: "توليد 3 مسارات",
    quickActionPrompt:
      "خذ الفرضية الحالية للقصة وقسّمها إلى 3 مسارات بديلة متباينة: تصعيد مباشر، انقلاب أو مفاجأة، وثمن غير متوقع، مع أثر كل مسار على الشخصيات والأسرار.",
    starters: [
      {
        label: "ماذا لو انقلب الحليف؟",
        prompt:
          "ماذا لو انقلب أقرب حليف للبطل على القصة؟ ولّد 3 مسارات بديلة.",
        icon: GitBranch,
      },
      {
        label: "ماذا لو انكشف السر مبكراً؟",
        prompt:
          "ماذا لو انكشف السر الرئيسي في منتصف القصة بدلاً من نهايتها؟ ولّد 3 مسارات بديلة.",
        icon: GitBranch,
      },
      {
        label: "ماذا لو مات البطل؟",
        prompt:
          "ماذا لو مات البطل في أول قوس قصصي؟ ولّد 3 مسارات بديلة.",
        icon: GitBranch,
      },
    ],
  },
  {
    value: "reader_lens",
    label: "نظرة القارئ",
    hint: "تقييم الوضوح والتشويق لقارئ جديد",
    icon: Eye,
    accentText: "text-[#1D4ED8] [html[data-theme='dark']_&]:text-[#93C5FD]",
    accentBorder: "border-[#2563EB]/45",
    accentSoft: "bg-[#DBEAFE]/80 [html[data-theme='dark']_&]:bg-[#2563EB]/15",
    accentGradient: "from-[#60A5FA] to-[#2563EB]",
    iconText: "text-white",
    chipActive:
      "border-[#2563EB]/60 bg-gradient-to-b from-[#60A5FA] to-[#2563EB] text-white shadow-[0_1px_4px_rgba(37,99,235,0.25)]",
    badge:
      "border-[#2563EB]/35 bg-[#DBEAFE] text-[#1E40AF] [html[data-theme='dark']_&]:border-[#2563EB]/40 [html[data-theme='dark']_&]:bg-[#2563EB]/20 [html[data-theme='dark']_&]:text-[#93C5FD]",
    iconTile:
      "bg-gradient-to-b from-[#60A5FA] to-[#2563EB] text-white",
    welcomeTitle: "غرفة القراءة النقدية",
    welcomeSubtitle: "تقييم الجذب والإيقاع والحوار.",
    roleSummary:
      "قارئ نقدي ومحرّر: يقيس الجذب والإيقاع والحوار ويقترح تعديلات فورية.",
    placeholder: "ألصق مشهداً أو فصلاً ليقيمه قارئ نقدي بصراحة…",
    quickActionLabel: "قيّم المشهد الآن",
    quickActionPrompt:
      "قيّم المشهد الحالي بعين قارئ نقدي ومحرّر: قوة الجذب، الإيقاع والتوتر، طبيعية الحوار، وتعديلات فورية مقترحة.",
    starters: [
      {
        label: "قيّم المشهد الحالي",
        prompt: "قيّم المشهد الحالي بعين قارئ نقدي ومحرّر بصراحة.",
        icon: Eye,
      },
      {
        label: "هل الخطاف قوي؟",
        prompt:
          "قيّم قوة الجذب في بداية القصة وهل تجعل القارئ يكمل القراءة؟",
        icon: Eye,
      },
      {
        label: "راجع الحوار",
        prompt: "راجع طبيعية الحوار في المشهد الحالي واقترح تعديلات فورية.",
        icon: Eye,
      },
    ],
  },
  {
    value: "manga_director",
    label: "مخرج المانجا",
    hint: "توجيه بصري للبانلات والزوايا",
    icon: Clapperboard,
    accentText: "text-[#334155] [html[data-theme='dark']_&]:text-[#CBD5E1]",
    accentBorder: "border-[#475569]/45",
    accentSoft: "bg-[#E2E8F0]/80 [html[data-theme='dark']_&]:bg-[#475569]/20",
    accentGradient: "from-[#64748B] to-[#1E293B]",
    iconText: "text-white",
    chipActive:
      "border-[#334155]/60 bg-gradient-to-b from-[#64748B] to-[#1E293B] text-white shadow-[0_1px_4px_rgba(51,65,85,0.25)]",
    badge:
      "border-[#475569]/35 bg-[#E2E8F0] text-[#1E293B] [html[data-theme='dark']_&]:border-[#64748B]/40 [html[data-theme='dark']_&]:bg-[#475569]/25 [html[data-theme='dark']_&]:text-[#CBD5E1]",
    iconTile:
      "bg-gradient-to-b from-[#64748B] to-[#1E293B] text-white",
    welcomeTitle: "استوديو إخراج المانجا",
    welcomeSubtitle: "مشهدك إلى بانلات مرقمة بزوايا وإضاءة.",
    roleSummary:
      "مخرج مانجا: يحوّل المشهد إلى بانلات مرقمة بزوايا وإضاءة وحركة وحوار وSFX.",
    placeholder: "صف المشهد أو الصقه لتحويله إلى بانلات مانجا مرقمة…",
    quickActionLabel: "تقطيع المشهد لبانلز",
    quickActionPrompt:
      "حوّل المشهد الحالي إلى بانلات مانجا مرقمة مع زاوية الكاميرا والتكوين والإضاءة والحركة والتعبير والحوار والمؤثرات الصوتية لكل بانل.",
    starters: [
      {
        label: "تقطيع المشهد الحالي",
        prompt:
          "حوّل المشهد الحالي إلى بانلات مانجا مرقمة مع تفاصيل الكاميرا والإضاءة والحركة والحوار وSFX.",
        icon: Clapperboard,
      },
      {
        label: "مشهد أكشن بصري",
        prompt:
          "حوّل مشهد الأكشن الحالي إلى بانلات مانجا ديناميكية مع زوايا قوية وإيقاع بصري.",
        icon: Clapperboard,
      },
      {
        label: "لحظة صمت درامية",
        prompt:
          "حوّل اللحظة الدرامية الحالية إلى بانلات مانجا تعتمد على الصمت والتكوين والإضاءة.",
        icon: Clapperboard,
      },
    ],
  },
];

export function getAgentModeOption(mode: AgentMode): AgentModeOption {
  return QUICK_MODE_OPTIONS.find((option) => option.value === mode) ?? QUICK_MODE_OPTIONS[0];
}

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
