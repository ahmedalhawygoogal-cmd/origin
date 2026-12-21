import type {
  MafiaEvent,
  MafiaGameConfig,
  MafiaGameState,
  MafiaMode,
  MafiaPersona,
  MafiaPhase,
  MafiaPlayer,
  MafiaPlayerCount,
  MafiaRole,
  MafiaWinner,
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

export const ROLE_DISTRIBUTION: Record<MafiaPlayerCount, MafiaRole[]> = {
  6: ["mafia", "detective", "doctor", "villager", "villager", "villager"],
  7: ["mafia", "mafia", "detective", "doctor", "villager", "villager", "villager"],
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

const DIALOGUE_BY_PERSONA: Record<string, string[]> = {
  youssef: [
    "لو ركزنا في توقيت ردود {target}، هنلاقي إنه بيغيّر رأيه بسرعة غريبة. دي إشارة تستاهل نقف عندها.",
    "أنا مش ضد {target}، بس هدوءه وسط الزحمة دي مش مريحني خالص. مين شايف نفس اللي أنا شايفه؟",
    "اللعبة واضحة لو فكرنا بالمنطق: المافيا بتحاول توجه الشك بعيد عن {target} النهارده.",
  ],
  noura: [
    "خذوا نفس شوي، ما نبي نتسرع. بس ملاحظتي على {target} إنه ساكت أكثر من اللازم من أول الجولة.",
    "ترى التحليل الهادئ يوضح الصورة أكثر من الصراخ. {target} لازم يوضح موقفه بكل صراحة.",
    "أنا أميل إني أسمع من {target} قبل ما أصوّت، رده هو اللي بيحسم قراري.",
  ],
  tariq: [
    "خلّونا مباشرِين بلا لف ودوران: أنا شاك في {target} من أول لحظة. اللي عنده دليل يطلعه.",
    "الموضوع بسيط، يا إما {target} يشرح ليش دافع بهالحماس، يا إما صوتي عليه.",
    "ما رح أضيّع الجولة بتردد، حركة {target} كانت مكشوفة أكثر من اللازم.",
  ],
  maya: [
    "والله برافو يا {target}، الأداء المسرحي كان ممتاز بس ناقصه تصديق بسيط. خلينا نشوف دليلك!",
    "يا جماعة إذا {target} قروي بريء فأنا أميرة القلعة. راجعوا كلامه بهدوء شوي.",
    "ما أحلى البراءة المفاجئة عند {target} لما الكاميرا تيجي عليه. أنا بس عم راقب.",
  ],
  omar: [
    "أني مو دافع عن نفسي عبث، بس أستغرب الكل يتجاهل {target} ويدور حولي أني!",
    "ترى لو خرجتوني اليوم راح تندمون بكرا. ركزوا شويه ويّ {target} وشوفوا شلون يتكلم.",
    "والله كلامكم علي مو منطقي، أني شاك بـ {target} لأنه يتكلم بدون أي دليل حقيقي.",
  ],
  salma: [
    "مش مطمنة لأي اتهام سريع، بس ملاحظة إن {target} تجنّب يجاوب على السؤال الأساسي.",
    "خلّينا نحسبها بحذر قبل ما نغلط. سلوك {target} محتاج مراجعة بسيطة في هالجولة.",
    "ما بدي نظلم حدا، لكن لو صوتنا ضاع اليوم رح نخسر. شو رأيكم بكلام {target}؟",
  ],
  karim: [
    "هاد الشي كيبان ليا فيه تمويه، {target} كيهدر بزاف باش ما نركزوش على التفاصيل المهمة.",
    "ما كنحسش بالراحة مع {target} اليوم، كيبان لي كيدور الهضرة باش يربح الوقت.",
    "خليونا نشوفو واش {target} غادي يبقا ثابت على رأيو إلى ضغطنا عليه شوية.",
  ],
};

const LAST_WORDS_BY_PERSONA: Record<string, string> = {
  youssef: "تمام… احكموا بالمنطق بعدي. راجعوا مين دفع التصويت عليّ النهارده وهتعرفوا الحقيقة.",
  noura: "يعطيكم العافية… ما عندي شي أخبيه. انتبهوا للي ظل ساكت طول النقاش.",
  tariq: "براحتكم، القرار صار. بس تذكروا إني حذّرتكم وبتعرفوا قريباً إنكم غلطتوا.",
  maya: "أوكي… طلّعتوني ببساطة! بس بالله لا تعطوا المافيا الفوز على طبق من ذهب بعدي.",
  omar: "كلّتلكم لا تستعجلون… الله يعين القرية بعد ما يطلع الحقيقي يضحك عليكم.",
  salma: "ما كنت بدي يصير هيك، بس ديروا بالكم من التسرّع بالجولة الجاية.",
  karim: "مزيان، ماشي مشكل. غير ردوا البال مزيان للي بقى ساكت وهو كيتبع التيار.",
};

export function getLastWordsText(player: MafiaPlayer): string {
  if (player.isHuman) {
    return "كان القرار قاسياً، أتمنى لأهل المدينة التوفيق في كشف الحقيقة.";
  }
  return LAST_WORDS_BY_PERSONA[player.id] ?? "حظاً موفقاً للجميع بعدي.";
}

let eventCounter = 0;

function nextEventId(prefix: string): string {
  eventCounter += 1;
  return `${prefix}-${eventCounter}-${Date.now()}`;
}

function shuffle<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickRandom<T>(list: T[]): T | undefined {
  if (list.length === 0) return undefined;
  return list[Math.floor(Math.random() * list.length)];
}

export function getCastPreview(
  mode: MafiaMode,
  count: MafiaPlayerCount,
  humanOverride?: { playerName?: string; playerDialect?: string },
): MafiaPersona[] {
  if (mode === "play") {
    const trimmedName = humanOverride?.playerName?.trim() ?? "";
    const trimmedDialect = humanOverride?.playerDialect?.trim() ?? "";
    const humanPersona: MafiaPersona = {
      ...HUMAN_PERSONA,
      name: trimmedName || DEFAULT_GAME_CONFIG.playerName,
      dialect: trimmedDialect || DEFAULT_GAME_CONFIG.playerDialect,
    };
    return [humanPersona, ...AI_CAST.slice(0, count - 1)];
  }
  return AI_CAST.slice(0, count);
}

export function checkWinner(players: MafiaPlayer[]): MafiaWinner {
  const alive = players.filter((p) => p.alive);
  const mafiaAlive = alive.filter((p) => p.role === "mafia").length;
  const townAlive = alive.length - mafiaAlive;
  if (mafiaAlive === 0) return "town";
  if (mafiaAlive >= townAlive) return "mafia";
  return null;
}

function makeSystemEvent(
  round: number,
  phase: MafiaPhase,
  kind: MafiaEvent["kind"],
  text: string,
): MafiaEvent {
  return {
    id: nextEventId(kind),
    round,
    phase,
    kind,
    text,
    timestamp: Date.now(),
  };
}

function makeSpeechEvent(
  round: number,
  phase: MafiaPhase,
  speaker: MafiaPlayer,
  text: string,
  kind: MafiaEvent["kind"] = "speech",
): MafiaEvent {
  return {
    id: nextEventId(kind),
    round,
    phase,
    kind,
    speakerId: speaker.id,
    speakerName: speaker.name,
    speakerColor: speaker.avatarColor,
    speakerMeta: `${speaker.dialect} · ${speaker.style}`,
    text,
    timestamp: Date.now(),
  };
}

export function createInitialGameState(
  configInput: MafiaGameConfig,
): MafiaGameState {
  const config: MafiaGameConfig = {
    ...DEFAULT_GAME_CONFIG,
    ...configInput,
    playerName: configInput.playerName.trim() || DEFAULT_GAME_CONFIG.playerName,
    playerDialect:
      configInput.playerDialect.trim() || DEFAULT_GAME_CONFIG.playerDialect,
  };
  const { mode, playerCount, preferredRole } = config;
  const cast = getCastPreview(mode, playerCount, {
    playerName: config.playerName,
    playerDialect: config.playerDialect,
  });
  const roles = shuffle(ROLE_DISTRIBUTION[playerCount]);

  // In Play mode, swap the chosen role into the human seat. The remaining
  // roles keep the exact same balanced distribution for the AI players.
  if (mode === "play" && preferredRole !== "random") {
    const humanIndex = cast.findIndex(
      (persona) => persona.id === HUMAN_PERSONA.id,
    );
    const roleIndex = roles.indexOf(preferredRole);
    if (humanIndex >= 0 && roleIndex >= 0) {
      [roles[humanIndex], roles[roleIndex]] = [roles[roleIndex], roles[humanIndex]];
    }
  }

  const players: MafiaPlayer[] = cast.map((persona, idx) => ({
    ...persona,
    isHuman: mode === "play" && persona.id === HUMAN_PERSONA.id,
    role: roles[idx],
    alive: true,
    revealedRole: mode === "watch" ? roles[idx] : undefined,
  }));

  const human = players.find((p) => p.isHuman);
  const events: MafiaEvent[] = [
    makeSystemEvent(
      1,
      "night",
      "night",
      "حلّ الليل الأول على القرية… تغمض العيون وتتحرك الأدوار السرية في صمت.",
    ),
  ];

  if (human) {
    events.push(
      makeSystemEvent(
        1,
        "night",
        "system",
        `دورك السري في هذه الجولة: ${ROLE_META[human.role].label} — ${ROLE_META[human.role].shortDesc}.`,
      ),
    );
  }

  return {
    config,
    mode,
    playerCount,
    phase: "night",
    round: 1,
    players,
    events,
    selectedTargetId: null,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    discussionQueue: [],
    discussionCursor: 0,
    humanSpokeThisRound: false,
    votes: {},
    voteCounts: {},
    lastNightSummary: null,
    lastWordsPlayerId: null,
    lastWordsReason: null,
    winner: null,
    detectiveNotes: {},
    detectiveClue: null,
  };
}

export function getValidNightTargets(state: MafiaGameState): string[] {
  const human = state.players.find((p) => p.isHuman);
  if (!human || !human.alive) return [];
  const alive = state.players.filter((p) => p.alive);
  switch (human.role) {
    case "mafia":
      return alive.filter((p) => p.role !== "mafia").map((p) => p.id);
    case "detective":
      return alive.filter((p) => p.id !== human.id).map((p) => p.id);
    case "doctor":
      return alive.map((p) => p.id);
    default:
      return [];
  }
}

export function getValidVoteTargets(state: MafiaGameState): string[] {
  const human = state.players.find((p) => p.isHuman);
  if (!human || !human.alive) return [];
  return state.players
    .filter((p) => p.alive && p.id !== human.id)
    .map((p) => p.id);
}

export function resolveNight(
  state: MafiaGameState,
  humanTargetId: string | null,
): MafiaGameState {
  const alive = state.players.filter((p) => p.alive);
  const human = state.players.find((p) => p.isHuman && p.alive);

  // Determine Mafia target
  const nonMafiaAlive = alive.filter((p) => p.role !== "mafia");
  let mafiaTargetId: string | null = null;
  if (human?.role === "mafia" && humanTargetId) {
    mafiaTargetId = humanTargetId;
  } else {
    mafiaTargetId = pickRandom(nonMafiaAlive)?.id ?? null;
  }

  // Determine Doctor save
  const aliveDoctor = alive.find((p) => p.role === "doctor");
  let doctorTargetId: string | null = null;
  if (aliveDoctor) {
    if (aliveDoctor.isHuman && humanTargetId) {
      doctorTargetId = humanTargetId;
    } else {
      doctorTargetId = pickRandom(alive)?.id ?? null;
    }
  }

  // Determine Detective check
  const aliveDetective = alive.find((p) => p.role === "detective");
  let detectiveTargetId: string | null = null;
  let detectiveFoundMafia: boolean | null = null;
  const nextDetectiveNotes = { ...state.detectiveNotes };
  let nextDetectiveClue = state.detectiveClue ?? null;
  if (aliveDetective) {
    if (aliveDetective.isHuman && humanTargetId) {
      detectiveTargetId = humanTargetId;
    } else {
      const candidates = alive.filter(
        (p) => p.id !== aliveDetective.id && nextDetectiveNotes[p.id] === undefined,
      );
      detectiveTargetId = pickRandom(candidates.length > 0 ? candidates : alive.filter((p) => p.id !== aliveDetective.id))?.id ?? null;
    }
    if (detectiveTargetId) {
      const found = state.players.find((p) => p.id === detectiveTargetId);
      detectiveFoundMafia = found?.role === "mafia";
      if (aliveDetective.isHuman || state.mode === "watch") {
        nextDetectiveNotes[detectiveTargetId] = detectiveFoundMafia;
        if (found) {
          nextDetectiveClue = {
            targetName: found.name,
            isMafia: detectiveFoundMafia,
            round: state.round,
          };
        }
      }
    }
  }

  const saved = Boolean(mafiaTargetId && doctorTargetId && mafiaTargetId === doctorTargetId);
  const eliminatedId = saved ? null : mafiaTargetId;
  const revealOnDeath = state.config.revealRoleOnDeath;

  const nextPlayers = state.players.map((p) => {
    if (eliminatedId && p.id === eliminatedId) {
      return {
        ...p,
        alive: false,
        eliminatedRound: state.round,
        eliminatedCause: "night" as const,
        revealedRole: revealOnDeath ? p.role : undefined,
      };
    }
    return p;
  });

  const nextEvents = [...state.events];

  if (aliveDetective?.isHuman && detectiveTargetId && detectiveFoundMafia !== null) {
    const checkedPlayer = nextPlayers.find((p) => p.id === detectiveTargetId);
    if (checkedPlayer) {
      nextEvents.push(
        makeSystemEvent(
          state.round,
          "morning",
          "investigation",
          detectiveFoundMafia
            ? `نتيجة الفحص السري: ${checkedPlayer.name} ينتمي إلى المافيا!`
            : `نتيجة الفحص السري: ${checkedPlayer.name} بريء (من أهل المدينة).`,
        ),
      );
    }
  }

  if (eliminatedId) {
    const victim = nextPlayers.find((p) => p.id === eliminatedId);
    const victimRoleText =
      victim && revealOnDeath ? ` (${ROLE_META[victim.role].label})` : "";
    nextEvents.push(
      makeSystemEvent(
        state.round,
        "morning",
        "morning",
        victim
          ? `أشرق صباح الجولة ${state.round}… تعرّض ${victim.name} لهجوم في الليل وخرج من اللعبة${victimRoleText}.`
          : `أشرق صباح الجولة ${state.round} بخبر مؤسف.`,
      ),
    );
  } else {
    nextEvents.push(
      makeSystemEvent(
        state.round,
        "morning",
        "morning",
        `أشرق صباح الجولة ${state.round} بسلام… أنقذ الطبيب ضحية الليلة من هجوم المافيا!`,
      ),
    );
  }

  const winner = checkWinner(nextPlayers);
  if (winner) {
    nextEvents.push(
      makeSystemEvent(
        state.round,
        "game_over",
        "verdict",
        winner === "town"
          ? "انتهت اللعبة: فوز أهل المدينة بعد القضاء على جميع أفراد المافيا."
          : "انتهت اللعبة: فوز المافيا بعد فرض سيطرتها على القرية.",
      ),
    );
  }

  return {
    ...state,
    phase: winner ? "game_over" : "morning",
    players: winner
      ? nextPlayers.map((p) => ({ ...p, revealedRole: p.role }))
      : nextPlayers,
    events: nextEvents,
    selectedTargetId: null,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    lastNightSummary: {
      targetedId: mafiaTargetId,
      saved,
      eliminatedId,
      detectiveTargetId,
      detectiveFoundMafia,
    },
    detectiveNotes: nextDetectiveNotes,
    detectiveClue: nextDetectiveClue,
    winner,
  };
}

export function startDiscussionPhase(state: MafiaGameState): MafiaGameState {
  const aiSpeakers = shuffle(
    state.players.filter((p) => p.alive && !p.isHuman).map((p) => p.id),
  );
  const nextEvents = [
    ...state.events,
    makeSystemEvent(
      state.round,
      "discussion",
      "system",
      `بدأ نقاش الجولة ${state.round} — شارك شكوكك أو تابع مداخلات اللاعبين.`,
    ),
  ];

  // Auto-deliver the first speaker's line in Watch mode or if human is eliminated so the screen feels lively right away.
  const baseState: MafiaGameState = {
    ...state,
    phase: "discussion",
    discussionQueue: aiSpeakers,
    discussionCursor: 0,
    humanSpokeThisRound: false,
    speakingPlayerId: aiSpeakers[0] ?? null,
    selectedTargetId: null,
    events: nextEvents,
  };

  return state.mode === "watch" ? advanceDiscussionStep(baseState) : baseState;
}

export function advanceDiscussionStep(state: MafiaGameState): MafiaGameState {
  if (state.discussionCursor >= state.discussionQueue.length) {
    return {
      ...state,
      phase: "voting",
      speakingPlayerId: null,
      selectedTargetId: null,
      votes: {},
      voteCounts: {},
      events: [
        ...state.events,
        makeSystemEvent(
          state.round,
          "voting",
          "system",
          "انتهى النقاش! حان وقت التصويت لإقصاء المشتبه به.",
        ),
      ],
    };
  }

  const speakerId = state.discussionQueue[state.discussionCursor];
  const speaker = state.players.find((p) => p.id === speakerId && p.alive);
  if (!speaker) {
    return advanceDiscussionStep({
      ...state,
      discussionCursor: state.discussionCursor + 1,
    });
  }

  const others = state.players.filter((p) => p.alive && p.id !== speaker.id);
  const target = pickRandom(others);
  const pool = DIALOGUE_BY_PERSONA[speaker.id] ?? [
    "أعتقد إن تصرفات {target} تستحق مراجعة قبل التصويت.",
  ];
  const rawLine = pickRandom(pool) ?? pool[0];
  const line = rawLine.replaceAll("{target}", target?.name ?? "أحد اللاعبين");

  const nextCursor = state.discussionCursor + 1;
  return {
    ...state,
    discussionCursor: nextCursor,
    speakingPlayerId: speaker.id,
    events: [...state.events, makeSpeechEvent(state.round, "discussion", speaker, line)],
  };
}

export function submitHumanSpeech(state: MafiaGameState, text: string): MafiaGameState {
  const cleaned = text.trim();
  const human = state.players.find((p) => p.isHuman && p.alive);
  if (!cleaned || !human) return state;

  const withHuman: MafiaGameState = {
    ...state,
    humanSpokeThisRound: true,
    speakingPlayerId: human.id,
    events: [...state.events, makeSpeechEvent(state.round, "discussion", human, cleaned)],
  };

  // Immediately follow with one AI reply if someone is still waiting in queue
  if (withHuman.discussionCursor < withHuman.discussionQueue.length) {
    return advanceDiscussionStep(withHuman);
  }
  return withHuman;
}

export function resolveVotes(
  state: MafiaGameState,
  humanVoteId: string | null,
): MafiaGameState {
  const alive = state.players.filter((p) => p.alive);
  const votes: Record<string, string> = {};
  const tally: Record<string, number> = {};

  for (const voter of alive) {
    let targetId: string | null = null;
    if (voter.isHuman) {
      targetId = humanVoteId;
    } else {
      const candidates = alive.filter((p) => p.id !== voter.id);
      // Slight preference to target non-teammates if mafia
      const preferred =
        voter.role === "mafia"
          ? candidates.filter((c) => c.role !== "mafia")
          : candidates;
      targetId = pickRandom(preferred.length > 0 ? preferred : candidates)?.id ?? null;
    }
    if (targetId) {
      votes[voter.id] = targetId;
      tally[targetId] = (tally[targetId] ?? 0) + 1;
    }
  }

  let topId: string | null = null;
  let topCount = 0;
  for (const [id, count] of Object.entries(tally)) {
    if (count > topCount) {
      topCount = count;
      topId = id;
    }
  }

  const eliminated = topId
    ? state.players.find((p) => p.id === topId) ?? null
    : null;

  const voteSummaryText = Object.entries(tally)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => {
      const p = state.players.find((item) => item.id === id);
      return `${p?.name ?? id} (${count})`;
    })
    .join(" · ");

  const nextEvents = [
    ...state.events,
    makeSystemEvent(
      state.round,
      "voting",
      "vote",
      `نتيجة التصويت: ${voteSummaryText}.`,
    ),
  ];

  if (!eliminated) {
    return {
      ...state,
      votes,
      voteCounts: tally,
      selectedTargetId: null,
      phase: "night",
      round: state.round + 1,
      events: [
        ...nextEvents,
        makeSystemEvent(
          state.round + 1,
          "night",
          "night",
          "لم يُتفق على إقصاء أحد… يحلّ الليل من جديد.",
        ),
      ],
    };
  }

  const revealOnDeath = state.config.revealRoleOnDeath;
  const nextPlayers = state.players.map((p) =>
    p.id === eliminated.id
      ? {
          ...p,
          alive: false,
          eliminatedRound: state.round,
          eliminatedCause: "vote" as const,
          revealedRole: revealOnDeath ? p.role : undefined,
        }
      : p,
  );

  nextEvents.push(
    makeSystemEvent(
      state.round,
      "last_words",
      "elimination",
      revealOnDeath
        ? `تم إقصاء ${eliminated.name} بتصويت القرية — دوره كان: ${ROLE_META[eliminated.role].label}.`
        : `تم إقصاء ${eliminated.name} بتصويت القرية.`,
    ),
  );

  return {
    ...state,
    players: nextPlayers,
    votes,
    voteCounts: tally,
    selectedTargetId: null,
    speakingPlayerId: eliminated.id,
    thinkingPlayerId: null,
    lastWordsPlayerId: eliminated.id,
    lastWordsReason: "vote",
    phase: "last_words",
    events: nextEvents,
  };
}

export function finishLastWords(state: MafiaGameState): MafiaGameState {
  const departed = state.lastWordsPlayerId
    ? state.players.find((p) => p.id === state.lastWordsPlayerId) ?? null
    : null;

  const nextEvents = [...state.events];
  if (departed) {
    const line = getLastWordsText(departed);
    nextEvents.push(makeSpeechEvent(state.round, "last_words", departed, line, "last_words"));
  }

  const winner = checkWinner(state.players);
  if (winner) {
    nextEvents.push(
      makeSystemEvent(
        state.round,
        "game_over",
        "verdict",
        winner === "town"
          ? "انتهت اللعبة: فوز أهل المدينة بعد كشف كل أفراد المافيا!"
          : "انتهت اللعبة: فوز المافيا بعد السيطرة على القرية!",
      ),
    );
    return {
      ...state,
      phase: "game_over",
      winner,
      players: state.players.map((p) => ({ ...p, revealedRole: p.role })),
      speakingPlayerId: null,
      lastWordsPlayerId: null,
      lastWordsReason: null,
      events: nextEvents,
    };
  }

  const nextRound = state.round + 1;
  nextEvents.push(
    makeSystemEvent(
      nextRound,
      "night",
      "night",
      `حلّ ليل الجولة ${nextRound}… تغمض القرية عيونها من جديد.`,
    ),
  );

  return {
    ...state,
    phase: "night",
    round: nextRound,
    speakingPlayerId: null,
    lastWordsPlayerId: null,
    lastWordsReason: null,
    selectedTargetId: null,
    votes: {},
    voteCounts: {},
    events: nextEvents,
  };
}
