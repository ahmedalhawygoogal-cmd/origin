import type {
  MafiaCastMember,
  MafiaGameConfig,
  MafiaMode,
  MafiaPersona,
  MafiaPhase,
  MafiaPlayerCount,
  MafiaRole,
} from "@/components/mafia/types";

export const PLAYER_DIALECT_OPTIONS: readonly string[] = [
  "مصري",
  "سعودي",
  "إماراتي",
  "كويتي",
  "أردني",
  "لبناني",
  "فلسطيني",
  "سوري",
  "عراقي",
  "مغربي",
];

export const DEFAULT_GAME_CONFIG: MafiaGameConfig = {
  mode: "play",
  playerCount: 6,
  preferredRole: "random",
  playerName: "أنت",
  playerDialect: "مصري",
  discussionRounds: 3,
  languageMode: "dialects",
  revealRoleOnDeath: true,
};

export const ROLE_META: Record<
  MafiaRole,
  {
    label: string;
    shortDesc: string;
    team: "mafia" | "town";
    nightPrompt: string;
    badgeTone: string;
  }
> = {
  mafia: {
    label: "مافيا",
    shortDesc: "يستهدف لاعباً كل ليلة ويخفي هويته في النقاش",
    team: "mafia",
    nightPrompt: "اختر لاعباً لاستهدافه هذه الليلة",
    badgeTone: "text-danger border-danger/30 bg-danger/10",
  },
  detective: {
    label: "محقق",
    shortDesc: "يفحص هوية لاعب واحد كل ليلة لكشف المافيا",
    team: "town",
    nightPrompt: "اختر لاعباً لفحص هويته سراً",
    badgeTone: "text-info border-info/30 bg-info/10",
  },
  doctor: {
    label: "طبيب",
    shortDesc: "يحمي لاعباً واحداً كل ليلة من هجوم المافيا",
    team: "town",
    nightPrompt: "اختر لاعباً لحمايته هذه الليلة",
    badgeTone: "text-success border-success/30 bg-success/10",
  },
  villager: {
    label: "قروي",
    shortDesc: "يراقب التناقضات ويصوّت لكشف المافيا في الصباح",
    team: "town",
    nightPrompt: "الليل يخيم على القرية… انتظر طلوع الصباح",
    badgeTone: "text-muted border-line bg-surface-2",
  },
};

export const PHASE_META: Record<
  MafiaPhase,
  {
    label: string;
    shortHint: string;
  }
> = {
  setup: {
    label: "إعداد الجولة",
    shortHint: "اختر الوضع وعدد اللاعبين ثم ابدأ",
  },
  night: {
    label: "ليل",
    shortHint: "الأدوار السرية تتحرك في هدوء",
  },
  morning: {
    label: "صباح",
    shortHint: "أهل القرية يجتمعون لمعرفة ما حدث",
  },
  discussion: {
    label: "نقاش",
    shortHint: "تبادل الشكوك والدفاع قبل التصويت",
  },
  voting: {
    label: "تصويت",
    shortHint: "اختر المشتبه به لإقصائه اليوم",
  },
  last_words: {
    label: "كلمة أخيرة",
    shortHint: "اللاعب المغادر يلقي كلمته الأخيرة",
  },
  game_over: {
    label: "انتهت اللعبة",
    shortHint: "انكشفت جميع الهويات والأدوار",
  },
};

export const ROLE_SUMMARY_TEXT: Record<MafiaPlayerCount, string> = {
  6: "1 مافيا · 1 محقق · 1 طبيب · 3 قرويين",
  7: "2 مافيا · 1 محقق · 1 طبيب · 3 قرويين",
};

export const AI_CAST: MafiaPersona[] = [
  {
    id: "youssef",
    name: "يوسف",
    dialect: "مصري",
    style: "تحليلي",
    avatarColor: "#c88a2e",
    avatarTint: "rgba(200, 138, 46, 0.14)",
    avatarShape: "hex",
  },
  {
    id: "noura",
    name: "نورة",
    dialect: "خليجي",
    style: "هادئ",
    avatarColor: "#0e7490",
    avatarTint: "rgba(14, 116, 144, 0.14)",
    avatarShape: "arch",
  },
  {
    id: "tariq",
    name: "طارق",
    dialect: "أردني",
    style: "مباشر",
    avatarColor: "#b91c1c",
    avatarTint: "rgba(185, 28, 28, 0.13)",
    avatarShape: "diamond",
  },
  {
    id: "maya",
    name: "مايا",
    dialect: "لبناني",
    style: "ساخر",
    avatarColor: "#7e22ce",
    avatarTint: "rgba(126, 34, 206, 0.13)",
    avatarShape: "crescent",
  },
  {
    id: "omar",
    name: "عمر",
    dialect: "عراقي",
    style: "دفاعي",
    avatarColor: "#15803d",
    avatarTint: "rgba(21, 128, 61, 0.13)",
    avatarShape: "shield",
  },
  {
    id: "salma",
    name: "سلمى",
    dialect: "فلسطيني",
    style: "حذر",
    avatarColor: "#1d4ed8",
    avatarTint: "rgba(29, 78, 216, 0.13)",
    avatarShape: "star",
  },
  {
    id: "karim",
    name: "كريم",
    dialect: "مغربي",
    style: "مراوغ",
    avatarColor: "#b45309",
    avatarTint: "rgba(180, 83, 9, 0.14)",
    avatarShape: "circle",
  },
];

export const HUMAN_PERSONA: MafiaPersona = {
  id: "you",
  name: "أنت",
  dialect: "لاعب",
  style: "مشارك",
  avatarColor: "#57534e",
  avatarTint: "rgba(87, 83, 78, 0.14)",
  avatarShape: "user",
};

export function getCastPreview(
  mode: MafiaMode,
  count: MafiaPlayerCount,
  humanOverride?: { playerName?: string; playerDialect?: string },
): MafiaCastMember[] {
  if (mode === "play") {
    const trimmedName = humanOverride?.playerName?.trim() ?? "";
    const trimmedDialect = humanOverride?.playerDialect?.trim() ?? "";
    const humanPersona: MafiaCastMember = {
      ...HUMAN_PERSONA,
      name: trimmedName || DEFAULT_GAME_CONFIG.playerName,
      dialect: trimmedDialect || DEFAULT_GAME_CONFIG.playerDialect,
      isHuman: true,
    };
    return [humanPersona, ...AI_CAST.slice(0, count - 1)];
  }
  return AI_CAST.slice(0, count);
}
