import {
  Clapperboard,
  Eye,
  GitBranch,
  ScanSearch,
  Sparkles,
  Swords,
  type LucideIcon,
} from "lucide-react";
import {
  isAgentWriteTool,
  type AgentCardStatus,
  type AgentMode,
  type AgentToolName,
} from "@/lib/ai/agent/types";
import { agentErrorMessage } from "@/lib/ai/agent/messages";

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
    accentText: "text-accent",
    accentBorder: "border-line",
    accentSoft: "bg-paper-2/70",
    accentGradient: "from-accent/15 to-accent/10",
    iconText: "text-accent",
    chipActive: "border-accent/40 bg-accent/12 text-ink",
    badge: "border-line bg-paper-2 text-ink-soft",
    iconTile: "bg-paper-2 text-accent",
    welcomeTitle: "مرحباً بك في الوكيل الإبداعي",
    welcomeSubtitle: "عصف ذهني وبناء عوالم وتطوير قصة.",
    placeholder: "اسأل عن قصتك…",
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
    accentText: "text-[#B45353] [html[data-theme='dark']_&]:text-[#E8A5A5]",
    accentBorder: "border-line",
    accentSoft: "bg-paper-2/70",
    accentGradient: "from-paper-2 to-paper-2",
    iconText: "text-[#B45353] [html[data-theme='dark']_&]:text-[#E8A5A5]",
    chipActive: "border-accent/40 bg-accent/12 text-ink",
    badge: "border-line bg-paper-2 text-ink-soft",
    iconTile: "bg-paper-2 text-[#B45353] [html[data-theme='dark']_&]:text-[#E8A5A5]",
    welcomeTitle: "مختبر كشف الثغرات",
    welcomeSubtitle: "تدقيق صارم للتناقضات والخط الزمني.",
    placeholder: "اكتب مشهداً أو فكرة أو سؤالاً لفحص الثغرات والتناقضات…",
    quickActionLabel: "فحص القصة الآن",
    quickActionPrompt:
      "افحص القصة الحالية كاملة: اقرأ دليل القصة والشخصيات والمشاهد والخط الزمني والأسرار، ثم اكشف الثغرات والتناقضات والنواقص والحلول المقترحة.",
    starters: [
      {
        label: "فحص شامل للقصة",
        prompt:
          "افحص دليل القصة والشخصيات والمشاهد والخط الزمني والأسرار وابحث عن كل الثغرات والتناقضات.",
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
          "راجع قوانين العالم في دليل القصة واكتشف القواعد التي تُخترق أو غير المبررة.",
        icon: ScanSearch,
      },
    ],
  },
  {
    value: "opponent_move",
    label: "خطوة الخصم",
    hint: "التفكير بعقل الخصم التالي",
    icon: Swords,
    accentText: "text-[#6D5B97] [html[data-theme='dark']_&]:text-[#C4B5E0]",
    accentBorder: "border-line",
    accentSoft: "bg-paper-2/70",
    accentGradient: "from-paper-2 to-paper-2",
    iconText: "text-[#6D5B97] [html[data-theme='dark']_&]:text-[#C4B5E0]",
    chipActive: "border-accent/40 bg-accent/12 text-ink",
    badge: "border-line bg-paper-2 text-ink-soft",
    iconTile: "bg-paper-2 text-[#6D5B97] [html[data-theme='dark']_&]:text-[#C4B5E0]",
    welcomeTitle: "غرفة تخطيط الخصم",
    welcomeSubtitle: "تفكير بعقل الخصم: قراءة، حركة، محاصرة.",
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
    accentText: "text-[#3B7A75] [html[data-theme='dark']_&]:text-[#94CEC9]",
    accentBorder: "border-line",
    accentSoft: "bg-paper-2/70",
    accentGradient: "from-paper-2 to-paper-2",
    iconText: "text-[#3B7A75] [html[data-theme='dark']_&]:text-[#94CEC9]",
    chipActive: "border-accent/40 bg-accent/12 text-ink",
    badge: "border-line bg-paper-2 text-ink-soft",
    iconTile: "bg-paper-2 text-[#3B7A75] [html[data-theme='dark']_&]:text-[#94CEC9]",
    welcomeTitle: "مختبر المسارات البديلة",
    welcomeSubtitle: "فرضية واحدة و3 مسارات بديلة متباينة.",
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
    accentText: "text-[#4A6B9B] [html[data-theme='dark']_&]:text-[#A5C0E4]",
    accentBorder: "border-line",
    accentSoft: "bg-paper-2/70",
    accentGradient: "from-paper-2 to-paper-2",
    iconText: "text-[#4A6B9B] [html[data-theme='dark']_&]:text-[#A5C0E4]",
    chipActive: "border-accent/40 bg-accent/12 text-ink",
    badge: "border-line bg-paper-2 text-ink-soft",
    iconTile: "bg-paper-2 text-[#4A6B9B] [html[data-theme='dark']_&]:text-[#A5C0E4]",
    welcomeTitle: "غرفة القراءة النقدية",
    welcomeSubtitle: "تقييم الجذب والإيقاع والحوار.",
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
    accentText: "text-muted",
    accentBorder: "border-line",
    accentSoft: "bg-paper-2/70",
    accentGradient: "from-paper-2 to-paper-2",
    iconText: "text-ink-soft",
    chipActive: "border-accent/40 bg-accent/12 text-ink",
    badge: "border-line bg-paper-2 text-ink-soft",
    iconTile: "bg-paper-2 text-ink-soft",
    welcomeTitle: "استوديو إخراج المانجا",
    welcomeSubtitle: "مشهدك إلى بانلات مرقمة بزوايا وإضاءة.",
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
  read_bible: "قراءة دليل القصة",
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
  read_bible: "قراءة دليل القصة",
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
    className: "border-accent/30 bg-accent/10 text-accent",
  },
  applied: {
    label: "مكتملة",
    className: "border-ok/30 bg-ok/10 text-ok",
  },
  rejected: {
    label: "متجاهلة",
    className: "border-line bg-paper-2 text-muted",
  },
  failed: {
    label: "فشلت",
    className: "border-danger/30 bg-danger/10 text-danger",
  },
};

export function formatAgentError(code: string): string {
  return agentErrorMessage(code);
}

export function formatStepLabel(
  step: { kind: string; label: string; tool?: AgentToolName },
): string {
  if (step.kind === "thinking") {
    return /checking tool results/i.test(step.label)
      ? "يراجع نتائج الأدوات…"
      : "يحلل طلبك…";
  }
  if (step.kind === "writing") return "يصوغ الرد…";
  if (step.kind === "done") return "اكتمل التحليل";
  if (step.tool) {
    if (step.tool === "create_world") return "يجهز العالم…";
    if (isAgentWriteTool(step.tool)) return "ينشئ الاقتراح…";
    return STEP_ARABIC_LABEL[step.tool] ?? step.label;
  }
  return step.label;
}
