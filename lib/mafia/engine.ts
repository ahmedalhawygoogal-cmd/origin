/**
 * Pure Mafia game engine.
 *
 * - No React, no browser APIs, no side effects on inputs.
 * - Every transition returns a new state object; the input state is never
 *   mutated.
 * - AI choices and role shuffles take an optional `rng` so tests can be
 *   deterministic.
 * - Seat order in `state.players` is the clockwise seat order used for the
 *   discussion rotation.
 */

import {
  buildPlaceholderLine,
  getLastWordsText,
} from "./placeholder-dialogue";

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

export type MafiaMode = "play" | "watch";

export type MafiaPlayerCount = 6 | 7;

export type MafiaRole = "mafia" | "detective" | "doctor" | "villager";

export type MafiaPreferredRole = "random" | MafiaRole;

export type MafiaDiscussionRounds = 2 | 3 | 4;

export type MafiaLanguageMode = "dialects" | "fusha" | "english";

export type MafiaPhase =
  | "setup"
  | "night"
  | "morning"
  | "discussion"
  | "voting"
  | "last_words"
  | "game_over";

export type MafiaWinner = "town" | "mafia" | null;

export type MafiaAvatarShape =
  | "hex"
  | "arch"
  | "diamond"
  | "crescent"
  | "shield"
  | "star"
  | "circle"
  | "user";

export interface MafiaGameConfig {
  mode: MafiaMode;
  playerCount: MafiaPlayerCount;
  preferredRole: MafiaPreferredRole;
  playerName: string;
  playerDialect: string;
  discussionRounds: MafiaDiscussionRounds;
  languageMode: MafiaLanguageMode;
  revealRoleOnDeath: boolean;
}

export interface MafiaPersona {
  id: string;
  name: string;
  dialect: string;
  style: string;
  avatarColor: string;
  avatarTint: string;
  avatarShape: MafiaAvatarShape;
}

/** Cast member passed to `createGame`. The human seat may set `isHuman`. */
export type MafiaCastMember = MafiaPersona & { isHuman?: boolean };

export interface MafiaPlayer extends MafiaPersona {
  isHuman: boolean;
  role: MafiaRole;
  alive: boolean;
  eliminatedRound?: number;
  eliminatedCause?: "night" | "vote";
  revealedRole?: MafiaRole;
}

export type MafiaEventKind =
  | "system"
  | "night"
  | "morning"
  | "elimination"
  | "speech"
  | "vote"
  | "investigation"
  | "last_words"
  | "whisper"
  | "verdict";

export type MafiaEventVisibility = "public" | "private";

export interface MafiaEvent {
  id: string;
  round: number;
  phase: MafiaPhase;
  kind: MafiaEventKind;
  speakerId?: string;
  speakerName?: string;
  speakerColor?: string;
  speakerMeta?: string;
  text: string;
  timestamp: number;
  /** `private` events are only visible to `ownerId`. */
  visibility: MafiaEventVisibility;
  ownerId?: string;
}

export interface MafiaNightSummary {
  /** Mafia victim (private: only mafia and the engine may use it). */
  targetedId: string | null;
  /** Doctor protection target (private: never exposed publicly). */
  doctorTargetId: string | null;
  saved: boolean;
  eliminatedId: string | null;
  detectiveTargetId: string | null;
  detectiveFoundMafia: boolean | null;
}

export interface MafiaDetectiveClue {
  targetId: string;
  targetName: string;
  isMafia: boolean;
  round: number;
}

export interface MafiaVoteRecord {
  round: number;
  votes: Record<string, string>;
  counts: Record<string, number>;
  eliminatedId: string | null;
  /** Top candidates when the vote tied (no elimination). */
  tiedIds: string[];
  tie: boolean;
}

export interface MafiaGameState {
  config: MafiaGameConfig;
  mode: MafiaMode;
  playerCount: MafiaPlayerCount;
  phase: MafiaPhase;
  /** Day/night cycle number, starting at 1. */
  round: number;
  /** Clockwise seat order; index 0 is the bottom-center seat. */
  players: MafiaPlayer[];
  events: MafiaEvent[];
  selectedTargetId: string | null;
  speakingPlayerId: string | null;
  thinkingPlayerId?: string | null;
  discussionQueue: string[];
  discussionCursor: number;
  /** Seat index that opens the current day's clockwise discussion. */
  discussionStartSeatIndex: number;
  humanSpokeThisRound: boolean;
  votes: Record<string, string>;
  voteCounts: Record<string, number>;
  voteHistory: MafiaVoteRecord[];
  lastNightSummary: MafiaNightSummary | null;
  /** Doctor's previous protection; blocks protecting the same player twice in a row. */
  lastProtectedId: string | null;
  lastWordsPlayerId: string | null;
  lastWordsReason: "night" | "vote" | null;
  winner: MafiaWinner;
  /** Latest detective clue (the UI only shows it to the detective or in Watch mode). */
  detectiveClue: MafiaDetectiveClue | null;
  /** Private clue history keyed by detective player id. */
  detectiveClues: Record<string, MafiaDetectiveClue[]>;
  /** Inspected seats for the human detective (or Watch mode) so seats can show marks. */
  detectiveNotes: Record<string, boolean>;
}

/* -------------------------------------------------------------------------- */
/*                                 Constants                                  */
/* -------------------------------------------------------------------------- */

export const ROLE_DISTRIBUTION: Record<MafiaPlayerCount, readonly MafiaRole[]> = {
  6: ["mafia", "detective", "doctor", "villager", "villager", "villager"],
  7: ["mafia", "mafia", "detective", "doctor", "villager", "villager", "villager"],
};

export const ROLE_LABELS: Record<MafiaRole, string> = {
  mafia: "مافيا",
  detective: "محقق",
  doctor: "طبيب",
  villager: "قروي",
};

export const MAFIA_DISCUSSION_ROUNDS: readonly MafiaDiscussionRounds[] = [2, 3, 4];

/* -------------------------------------------------------------------------- */
/*                             Small utilities                                */
/* -------------------------------------------------------------------------- */

export type Rng = () => number;

function normalizeRounds(value: number): MafiaDiscussionRounds {
  return value === 2 || value === 4 ? value : 3;
}

function pickRandom<T>(list: readonly T[], rng: Rng): T | undefined {
  if (list.length === 0) return undefined;
  const index = Math.floor(rng() * list.length);
  return list[Math.min(list.length - 1, Math.max(0, index))];
}

function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Collapses whitespace and caps model-provided text before it enters state. */
function clampText(value: string, maxLength: number): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

/* -------------------------------------------------------------------------- */
/*                               Event helpers                                */
/* -------------------------------------------------------------------------- */

type MafiaEventDraft = Omit<MafiaEvent, "id" | "timestamp">;

function createEventLog(state: MafiaGameState) {
  const events: MafiaEvent[] = [...state.events];
  return {
    events,
    push(draft: MafiaEventDraft): MafiaEvent {
      const event: MafiaEvent = {
        ...draft,
        id: `evt-${draft.round}-${draft.phase}-${draft.kind}-${events.length}`,
        timestamp: Date.now(),
      };
      events.push(event);
      return event;
    },
  };
}

function systemDraft(
  round: number,
  phase: MafiaPhase,
  kind: MafiaEventKind,
  text: string,
  options?: { visibility?: MafiaEventVisibility; ownerId?: string },
): MafiaEventDraft {
  return {
    round,
    phase,
    kind,
    text,
    visibility: options?.visibility ?? "public",
    ownerId: options?.ownerId,
  };
}

function speechDraft(
  round: number,
  phase: MafiaPhase,
  speaker: MafiaPlayer,
  text: string,
  kind: MafiaEventKind = "speech",
): MafiaEventDraft {
  return {
    round,
    phase,
    kind,
    speakerId: speaker.id,
    speakerName: speaker.name,
    speakerColor: speaker.avatarColor,
    speakerMeta: `${speaker.dialect} · ${speaker.style}`,
    text,
    visibility: "public",
  };
}

/** True when `playerId` may read the given event. */
export function isEventVisibleTo(
  event: MafiaEvent,
  playerId: string | null | undefined,
): boolean {
  if (event.visibility !== "private") return true;
  return Boolean(playerId && event.ownerId === playerId);
}

/** Events that are public facts for every viewer. */
export function getPublicEvents(state: MafiaGameState): MafiaEvent[] {
  return state.events.filter((event) => event.visibility !== "private");
}

/** Events visible to one player (public events + their own private events). */
export function getEventsFor(
  state: MafiaGameState,
  playerId: string | null | undefined,
): MafiaEvent[] {
  return state.events.filter((event) => isEventVisibleTo(event, playerId));
}

/* -------------------------------------------------------------------------- */
/*                              Win conditions                                */
/* -------------------------------------------------------------------------- */

/**
 * Town wins when no mafia is alive.
 * Mafia wins when mafia count is at least the non-mafia count.
 */
export function checkWinner(players: readonly MafiaPlayer[]): MafiaWinner {
  const alive = players.filter((p) => p.alive);
  const mafiaAlive = alive.filter((p) => p.role === "mafia").length;
  const nonMafiaAlive = alive.length - mafiaAlive;
  if (mafiaAlive === 0) return "town";
  if (mafiaAlive >= nonMafiaAlive) return "mafia";
  return null;
}

/* -------------------------------------------------------------------------- */
/*                           Clockwise seat order                             */
/* -------------------------------------------------------------------------- */

/**
 * Build the speaking order clockwise from `startSeatIndex`, wrapping around
 * the table. Seats are the seat order in `state.players`.
 */
export function getClockwiseOrder(
  state: Pick<MafiaGameState, "players">,
  startSeatIndex: number,
  options: { aliveOnly?: boolean } = {},
): string[] {
  const players = state.players;
  const count = players.length;
  if (count === 0) return [];
  const start = ((startSeatIndex % count) + count) % count;
  const order: string[] = [];
  for (let offset = 0; offset < count; offset += 1) {
    const player = players[(start + offset) % count];
    if (options.aliveOnly && !player.alive) continue;
    order.push(player.id);
  }
  return order;
}

/** Next alive seat clockwise after `currentSeatIndex` (skips eliminated seats). */
function findNextAliveSeatIndex(
  players: readonly MafiaPlayer[],
  currentSeatIndex: number,
): number {
  const count = players.length;
  if (count === 0) return 0;
  const start = ((currentSeatIndex % count) + count) % count;
  for (let step = 1; step <= count; step += 1) {
    const index = (start + step) % count;
    if (players[index].alive) return index;
  }
  return start;
}

/**
 * Full discussion schedule: `config.discussionRounds` complete clockwise
 * passes across the alive players, starting from `discussionStartSeatIndex`.
 */
export function buildDiscussionQueue(state: MafiaGameState): string[] {
  const passes = normalizeRounds(state.config.discussionRounds);
  const passOrder = getClockwiseOrder(state, state.discussionStartSeatIndex, {
    aliveOnly: true,
  });
  if (passOrder.length === 0) return [];
  const queue: string[] = [];
  for (let pass = 0; pass < passes; pass += 1) {
    queue.push(...passOrder);
  }
  return queue;
}

/* -------------------------------------------------------------------------- */
/*                              Role dealing                                  */
/* -------------------------------------------------------------------------- */

/**
 * Shuffle the balanced role distribution. In Play mode, `preferredRole` is
 * swapped into `humanIndex`; all remaining roles stay fairly shuffled.
 */
export function dealRoles(
  playerCount: MafiaPlayerCount,
  humanIndex: number,
  preferredRole: MafiaPreferredRole,
  rng: Rng = Math.random,
): MafiaRole[] {
  const roles = shuffle(ROLE_DISTRIBUTION[playerCount], rng);
  if (
    humanIndex >= 0 &&
    humanIndex < roles.length &&
    preferredRole !== "random"
  ) {
    const preferredIndex = roles.indexOf(preferredRole);
    if (preferredIndex >= 0 && preferredIndex !== humanIndex) {
      [roles[humanIndex], roles[preferredIndex]] = [
        roles[preferredIndex],
        roles[humanIndex],
      ];
    }
  }
  return roles;
}

/* -------------------------------------------------------------------------- */
/*                              Game creation                                 */
/* -------------------------------------------------------------------------- */

export function createGame(
  configInput: MafiaGameConfig,
  cast: readonly MafiaCastMember[],
  rng: Rng = Math.random,
): MafiaGameState {
  const playerCount = configInput.playerCount;
  if (playerCount !== 6 && playerCount !== 7) {
    throw new Error(`Unsupported player count: ${String(playerCount)}`);
  }
  if (cast.length < playerCount) {
    throw new Error(
      `Mafia cast needs ${playerCount} players, got ${cast.length}`,
    );
  }

  const config: MafiaGameConfig = {
    ...configInput,
    playerName: configInput.playerName.trim() || "أنت",
    playerDialect: configInput.playerDialect.trim() || "مصري",
    discussionRounds: normalizeRounds(configInput.discussionRounds),
  };
  const { mode, preferredRole } = config;
  const seats = cast.slice(0, playerCount);
  const flaggedHuman = seats.findIndex((seat) => seat.isHuman === true);
  const humanIndex = mode === "play" ? (flaggedHuman >= 0 ? flaggedHuman : 0) : -1;
  const roles = dealRoles(playerCount, humanIndex, preferredRole, rng);

  const players: MafiaPlayer[] = seats.map((seat, index) => ({
    id: seat.id,
    name: seat.name,
    dialect: seat.dialect,
    style: seat.style,
    avatarColor: seat.avatarColor,
    avatarTint: seat.avatarTint,
    avatarShape: seat.avatarShape,
    isHuman: mode === "play" && index === humanIndex,
    role: roles[index],
    alive: true,
    revealedRole: mode === "watch" ? roles[index] : undefined,
  }));

  const human = players.find((player) => player.isHuman) ?? null;
  const baseState: MafiaGameState = {
    config,
    mode,
    playerCount,
    phase: "night",
    round: 1,
    players,
    events: [],
    selectedTargetId: null,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    discussionQueue: [],
    discussionCursor: 0,
    discussionStartSeatIndex: 0,
    humanSpokeThisRound: false,
    votes: {},
    voteCounts: {},
    voteHistory: [],
    lastNightSummary: null,
    lastProtectedId: null,
    lastWordsPlayerId: null,
    lastWordsReason: null,
    winner: null,
    detectiveClue: null,
    detectiveClues: {},
    detectiveNotes: {},
  };

  const log = createEventLog(baseState);
  log.push(
    systemDraft(
      1,
      "night",
      "night",
      "حلّ الليل الأول على القرية… تغمض العيون وتتحرك الأدوار السرية في صمت.",
    ),
  );
  if (human) {
    log.push(
      systemDraft(
        1,
        "night",
        "system",
        `دورك السري في هذه الجولة: ${ROLE_LABELS[human.role]}.`,
        { visibility: "private", ownerId: human.id },
      ),
    );
  }

  return { ...baseState, events: log.events };
}

/* -------------------------------------------------------------------------- */
/*                            Valid target pickers                            */
/* -------------------------------------------------------------------------- */

/**
 * Legal night targets for one player:
 * - Mafia: alive non-mafia players.
 * - Detective: alive players other than themself.
 * - Doctor: alive players (self allowed) excluding `lastProtectedId`.
 * - Villager: none.
 */
export function getNightTargetsFor(
  state: MafiaGameState,
  playerId: string,
): string[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive) return [];
  const alive = state.players.filter((p) => p.alive);
  switch (player.role) {
    case "mafia":
      return alive.filter((p) => p.role !== "mafia").map((p) => p.id);
    case "detective":
      return alive.filter((p) => p.id !== player.id).map((p) => p.id);
    case "doctor":
      return alive
        .filter((p) => p.id !== state.lastProtectedId)
        .map((p) => p.id);
    default:
      return [];
  }
}

export function getValidNightTargets(state: MafiaGameState): string[] {
  const human = state.players.find((p) => p.isHuman);
  return human ? getNightTargetsFor(state, human.id) : [];
}

/** Legal vote targets for one player: every other alive player. */
export function getVoteTargetsFor(
  state: MafiaGameState,
  playerId: string,
): string[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive) return [];
  return state.players
    .filter((p) => p.alive && p.id !== player.id)
    .map((p) => p.id);
}

export function getValidVoteTargets(state: MafiaGameState): string[] {
  const human = state.players.find((p) => p.isHuman);
  return human ? getVoteTargetsFor(state, human.id) : [];
}

/* -------------------------------------------------------------------------- */
/*                          AI turn helpers                                   */
/* -------------------------------------------------------------------------- */

export interface MafiaAiNightActor {
  playerId: string;
  role: "mafia" | "doctor" | "detective";
}

/**
 * Alive AI players that must make a night decision, in a stable order.
 * The mafia team acts once: when the human is an alive mafia, the human
 * decides and no AI mafia turn is scheduled.
 */
export function getAiNightActors(state: MafiaGameState): MafiaAiNightActor[] {
  if (state.phase !== "night") return [];
  const alive = state.players.filter((p) => p.alive);
  const humanMafiaAlive = alive.some((p) => p.isHuman && p.role === "mafia");
  const actors: MafiaAiNightActor[] = [];

  const mafia = alive.find((p) => !p.isHuman && p.role === "mafia");
  if (mafia && !humanMafiaAlive) {
    actors.push({ playerId: mafia.id, role: "mafia" });
  }
  const doctor = alive.find((p) => !p.isHuman && p.role === "doctor");
  if (doctor) actors.push({ playerId: doctor.id, role: "doctor" });
  const detective = alive.find((p) => !p.isHuman && p.role === "detective");
  if (detective) actors.push({ playerId: detective.id, role: "detective" });

  return actors.filter(
    (actor) => getNightTargetsFor(state, actor.playerId).length > 0,
  );
}

/** Alive AI voters during the voting phase. */
export function getAiVoters(state: MafiaGameState): string[] {
  if (state.phase !== "voting") return [];
  return state.players
    .filter((player) => player.alive && !player.isHuman)
    .map((player) => player.id);
}

/**
 * The alive AI mafia teammate of the human mafia in a 7-player Play game, or
 * null when there is no whisper partner. Only private night whispers use it.
 */
export function getMafiaWhisperPartner(
  state: MafiaGameState,
  ownerId: string,
): MafiaPlayer | null {
  if (state.mode !== "play") return null;
  const human = state.players.find((player) => player.id === ownerId);
  if (!human || !human.isHuman || !human.alive || human.role !== "mafia") {
    return null;
  }
  return (
    state.players.find(
      (player) =>
        player.alive && !player.isHuman && player.role === "mafia",
    ) ?? null
  );
}

/** Private night whisper events between the human mafia and their AI partner. */
export function getMafiaWhisperThread(
  state: MafiaGameState,
  ownerId: string,
): MafiaEvent[] {
  return state.events
    .filter(
      (event) =>
        event.kind === "whisper" &&
        event.round === state.round &&
        event.phase === "night" &&
        event.visibility === "private" &&
        event.ownerId === ownerId,
    )
    .map((event) => ({ ...event }));
}

/**
 * Record one private night whisper. The human may send only one quick reply
 * per night; the AI partner sends the opening suggestion and at most one
 * answer to that reply. Whisper events are private to the human mafia, so no
 * public log, transcript or non-mafia context can ever see them.
 */
export function recordMafiaWhisper(
  state: MafiaGameState,
  input: { ownerId: string; speakerId: string; text: string },
): MafiaGameState {
  const cleaned = clampText(input.text, 240);
  if (!cleaned || state.phase !== "night") return state;
  if (state.mode !== "play") return state;
  const human = state.players.find(
    (player) =>
      player.id === input.ownerId &&
      player.isHuman &&
      player.alive &&
      player.role === "mafia",
  );
  if (!human) return state;
  const speaker = state.players.find(
    (player) =>
      player.id === input.speakerId &&
      player.alive &&
      player.role === "mafia",
  );
  if (!speaker) return state;
  if (speaker.isHuman && speaker.id !== human.id) return state;

  const roundWhispers = state.events.filter(
    (event) =>
      event.kind === "whisper" &&
      event.round === state.round &&
      event.phase === "night" &&
      event.ownerId === human.id,
  );
  if (speaker.isHuman) {
    if (roundWhispers.some((event) => event.speakerId === human.id)) {
      return state;
    }
  } else {
    const aiCount = roundWhispers.filter(
      (event) => event.speakerId !== human.id,
    ).length;
    const hasReply = roundWhispers.some(
      (event) => event.speakerId === human.id,
    );
    if (aiCount >= (hasReply ? 2 : 1)) return state;
  }

  const log = createEventLog(state);
  log.push({
    round: state.round,
    phase: "night",
    kind: "whisper",
    speakerId: speaker.id,
    speakerName: speaker.name,
    speakerColor: speaker.avatarColor,
    speakerMeta: `${speaker.dialect} · ${speaker.style}`,
    text: cleaned,
    visibility: "private",
    ownerId: human.id,
  });
  return { ...state, events: log.events, thinkingPlayerId: null };
}

/* -------------------------------------------------------------------------- */
/*                          Night resolution                                  */
/* -------------------------------------------------------------------------- */

/** AI decisions for one night; every id is re-validated against the rules. */
export interface MafiaAiNightChoices {
  mafiaTargetId?: string | null;
  doctorTargetId?: string | null;
  detectiveTargetId?: string | null;
}

export function resolveNight(
  state: MafiaGameState,
  humanTargetId: string | null,
  rng: Rng = Math.random,
  aiChoices: MafiaAiNightChoices = {},
): MafiaGameState {
  if (state.phase === "game_over") return state;
  const alive = state.players.filter((p) => p.alive);
  if (alive.length === 0) return state;

  const human = alive.find((p) => p.isHuman) ?? null;
  const requestedTarget = humanTargetId
    ? alive.find((p) => p.id === humanTargetId) ?? null
    : null;
  const validHumanTarget =
    human &&
    requestedTarget &&
    getNightTargetsFor(state, human.id).includes(requestedTarget.id)
      ? requestedTarget
      : null;

  // --- Mafia: one alive non-mafia victim ---
  const aliveMafia = alive.filter((p) => p.role === "mafia");
  const nonMafiaAlive = alive.filter((p) => p.role !== "mafia");
  let mafiaTargetId: string | null = null;
  if (human && human.role === "mafia") {
    mafiaTargetId = validHumanTarget
      ? validHumanTarget.id
      : (pickRandom(nonMafiaAlive, rng)?.id ?? null);
  } else {
    const aiMafiaActor = aliveMafia.find((p) => !p.isHuman) ?? null;
    const aiMafiaChoice = aiChoices.mafiaTargetId;
    const aiMafiaValid =
      aiMafiaActor &&
      aiMafiaChoice &&
      getNightTargetsFor(state, aiMafiaActor.id).includes(aiMafiaChoice)
        ? aiMafiaChoice
        : null;
    if (aiMafiaValid) {
      mafiaTargetId = aiMafiaValid;
    } else if (aliveMafia.length > 0) {
      mafiaTargetId = pickRandom(nonMafiaAlive, rng)?.id ?? null;
    }
  }

  // --- Doctor: one alive player, self allowed, no repeat of lastProtectedId ---
  const doctor = alive.find((p) => p.role === "doctor") ?? null;
  let doctorTargetId: string | null = null;
  if (doctor) {
    const allowedIds = getNightTargetsFor(state, doctor.id);
    const allowedPlayers = alive.filter((p) => allowedIds.includes(p.id));
    const doctorChoice = aiChoices.doctorTargetId;
    if (human && human.id === doctor.id && validHumanTarget) {
      doctorTargetId = validHumanTarget.id;
    } else if (
      !(human && human.id === doctor.id) &&
      doctorChoice &&
      allowedIds.includes(doctorChoice)
    ) {
      doctorTargetId = doctorChoice;
    } else {
      doctorTargetId = pickRandom(allowedPlayers, rng)?.id ?? null;
    }
  }

  // --- Detective: one alive player, not self, ideally uninspected ---
  const detective = alive.find((p) => p.role === "detective") ?? null;
  let detectiveTargetId: string | null = null;
  let detectiveFoundMafia: boolean | null = null;
  let nextClue: MafiaDetectiveClue | null = null;
  const detectiveClues: Record<string, MafiaDetectiveClue[]> = {
    ...state.detectiveClues,
  };
  const detectiveNotes: Record<string, boolean> = { ...state.detectiveNotes };

  if (detective) {
    const previousClues = state.detectiveClues[detective.id] ?? [];
    const candidates = alive.filter((p) => p.id !== detective.id);
    const allowedIds = getNightTargetsFor(state, detective.id);
    const detectiveChoice = aiChoices.detectiveTargetId;
    if (human && human.id === detective.id && validHumanTarget) {
      detectiveTargetId = validHumanTarget.id;
    } else if (
      !(human && human.id === detective.id) &&
      detectiveChoice &&
      allowedIds.includes(detectiveChoice)
    ) {
      detectiveTargetId = detectiveChoice;
    } else {
      const inspectedIds = new Set(previousClues.map((clue) => clue.targetId));
      const uninspected = candidates.filter((p) => !inspectedIds.has(p.id));
      detectiveTargetId =
        pickRandom(uninspected.length > 0 ? uninspected : candidates, rng)?.id ??
        null;
    }
    if (detectiveTargetId) {
      const found = state.players.find((p) => p.id === detectiveTargetId);
      if (found) {
        nextClue = {
          targetId: found.id,
          targetName: found.name,
          isMafia: found.role === "mafia",
          round: state.round,
        };
        detectiveFoundMafia = nextClue.isMafia;
        detectiveClues[detective.id] = [...previousClues, nextClue];
        if (detective.isHuman || state.mode === "watch") {
          detectiveNotes[found.id] = nextClue.isMafia;
        }
      }
    }
  }

  // --- Morning resolution ---
  const saved = Boolean(
    mafiaTargetId && doctorTargetId && mafiaTargetId === doctorTargetId,
  );
  // Night kills are immediate: no last-words phase.
  const eliminatedId = mafiaTargetId && !saved ? mafiaTargetId : null;
  const canReveal = state.config.revealRoleOnDeath || state.mode === "watch";
  const nextProtectedId = doctor
    ? (doctorTargetId ?? state.lastProtectedId)
    : state.lastProtectedId;

  const nextPlayers: MafiaPlayer[] = state.players.map((player) => {
    if (eliminatedId && player.id === eliminatedId) {
      return {
        ...player,
        alive: false,
        eliminatedRound: state.round,
        eliminatedCause: "night" as const,
        revealedRole: canReveal ? player.role : undefined,
      };
    }
    return player;
  });

  const log = createEventLog(state);

  // Private inspection result for the human detective (public in Watch mode).
  if (nextClue && detective && (detective.isHuman || state.mode === "watch")) {
    const text = nextClue.isMafia
      ? `نتيجة الفحص السري: ${nextClue.targetName} ينتمي إلى المافيا!`
      : `نتيجة الفحص السري: ${nextClue.targetName} بريء (من أهل المدينة).`;
    log.push(
      systemDraft(state.round, "morning", "investigation", text, {
        visibility: detective.isHuman ? "private" : "public",
        ownerId: detective.isHuman ? detective.id : undefined,
      }),
    );
  }

  const eliminated = eliminatedId
    ? nextPlayers.find((p) => p.id === eliminatedId) ?? null
    : null;
  if (eliminated) {
    const roleText = canReveal ? ` (${ROLE_LABELS[eliminated.role]})` : "";
    log.push(
      systemDraft(
        state.round,
        "morning",
        "morning",
        `أشرق صباح الجولة ${state.round}… تعرّض ${eliminated.name} لهجوم في الليل وخرج من اللعبة${roleText}.`,
      ),
    );
  } else if (saved) {
    // Never reveal who the doctor is; only that the attack was stopped.
    log.push(
      systemDraft(
        state.round,
        "morning",
        "morning",
        `أشرق صباح الجولة ${state.round} بسلام… أوقف الطبيب هجوم الليلة دون أن يُعرف من هو.`,
      ),
    );
  } else {
    log.push(
      systemDraft(
        state.round,
        "morning",
        "morning",
        `أشرق صباح الجولة ${state.round} بسلام… لم يحدث شيء هذه الليلة.`,
      ),
    );
  }

  // Immediate win check after the night elimination.
  const winner = checkWinner(nextPlayers);
  if (winner) {
    log.push(
      systemDraft(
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
    events: log.events,
    selectedTargetId: null,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    lastWordsPlayerId: null,
    lastWordsReason: null,
    lastNightSummary: {
      targetedId: mafiaTargetId,
      doctorTargetId,
      saved,
      eliminatedId,
      detectiveTargetId,
      detectiveFoundMafia,
    },
    lastProtectedId: nextProtectedId,
    detectiveClue: nextClue ?? state.detectiveClue,
    detectiveClues,
    detectiveNotes,
    winner,
  };
}

/* -------------------------------------------------------------------------- */
/*                            Discussion phase                                */
/* -------------------------------------------------------------------------- */

export function startDiscussionPhase(state: MafiaGameState): MafiaGameState {
  if (state.phase === "game_over") return state;
  const passes = normalizeRounds(state.config.discussionRounds);
  const queue = buildDiscussionQueue(state);
  const log = createEventLog(state);
  log.push(
    systemDraft(
      state.round,
      "discussion",
      "system",
      `بدأ نقاش الجولة ${state.round} — يتحدث كل لاعب بالترتيب حول الطاولة (${passes} جولات نقاش).`,
    ),
  );
  return {
    ...state,
    phase: "discussion",
    discussionQueue: queue,
    discussionCursor: 0,
    humanSpokeThisRound: false,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    selectedTargetId: null,
    votes: {},
    voteCounts: {},
    events: log.events,
  };
}

/** True only when the next queued speaker is the alive human in Play mode. */
export function isHumanDiscussionTurn(state: MafiaGameState): boolean {
  if (state.phase !== "discussion" || state.mode !== "play") return false;
  const human = state.players.find((p) => p.isHuman);
  if (!human || !human.alive) return false;
  if (state.discussionCursor >= state.discussionQueue.length) return false;
  return state.discussionQueue[state.discussionCursor] === human.id;
}

function beginVoting(state: MafiaGameState): MafiaGameState {
  const log = createEventLog(state);
  log.push(
    systemDraft(
      state.round,
      "voting",
      "system",
      "انتهى النقاش! حان وقت التصويت لإقصاء المشتبه به.",
    ),
  );
  return {
    ...state,
    phase: "voting",
    discussionCursor: state.discussionQueue.length,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    selectedTargetId: null,
    votes: {},
    voteCounts: {},
    events: log.events,
  };
}

/**
 * Advance one step through the clockwise discussion queue.
 * Human turns are paused by the UI; calling this while the cursor is on the
 * human seat skips that turn (the user pressed "skip").
 */
export function advanceDiscussionStep(
  state: MafiaGameState,
  rng: Rng = Math.random,
): MafiaGameState {
  if (state.phase !== "discussion") return state;
  const queue = state.discussionQueue;
  let cursor = state.discussionCursor;

  while (cursor < queue.length) {
    const speakerId = queue[cursor];
    cursor += 1;
    const speaker = state.players.find(
      (player) => player.id === speakerId && player.alive,
    );
    if (!speaker) continue;
    if (speaker.isHuman && state.mode === "play") {
      // Human turns are paused by the UI and recorded by submitHumanSpeech.
      continue;
    }

    const others = state.players.filter(
      (player) => player.alive && player.id !== speaker.id,
    );
    const target = pickRandom(others, rng);
    const line = buildPlaceholderLine(
      speaker.id,
      target?.name ?? "أحد اللاعبين",
      rng,
    );
    const log = createEventLog(state);
    log.push(speechDraft(state.round, "discussion", speaker, line));
    return {
      ...state,
      discussionCursor: cursor,
      speakingPlayerId: speaker.id,
      thinkingPlayerId: null,
      events: log.events,
    };
  }

  return beginVoting({ ...state, discussionCursor: queue.length });
}

/** Record the human's discussion line when it is their clockwise turn. */
export function submitHumanSpeech(
  state: MafiaGameState,
  text: string,
): MafiaGameState {
  const cleaned = clampText(text, 600);
  if (!cleaned) return state;
  if (state.phase !== "discussion") return state;
  const human = state.players.find((p) => p.isHuman && p.alive);
  if (!human) return state;
  if (!isHumanDiscussionTurn(state)) return state;

  const log = createEventLog(state);
  log.push(speechDraft(state.round, "discussion", human, cleaned));
  return {
    ...state,
    humanSpokeThisRound: true,
    discussionCursor: state.discussionCursor + 1,
    speakingPlayerId: human.id,
    thinkingPlayerId: null,
    events: log.events,
  };
}

/**
 * The next alive AI speaker in the clockwise queue, or null when the queue is
 * finished or paused on the human seat.
 */
export function getPendingAiDiscussionSpeaker(
  state: MafiaGameState,
): MafiaPlayer | null {
  if (state.phase !== "discussion") return null;
  for (
    let index = state.discussionCursor;
    index < state.discussionQueue.length;
    index += 1
  ) {
    const candidate = state.players.find(
      (player) => player.id === state.discussionQueue[index] && player.alive,
    );
    if (!candidate) continue;
    if (candidate.isHuman && state.mode === "play") return null;
    return candidate;
  }
  return null;
}

/** Record an AI discussion line for the current queued speaker. */
export function recordAiDiscussionSpeech(
  state: MafiaGameState,
  playerId: string,
  text: string,
): MafiaGameState {
  const cleaned = clampText(text, 480);
  if (!cleaned || state.phase !== "discussion") return state;
  const speaker = state.players.find(
    (player) => player.id === playerId && player.alive,
  );
  if (!speaker) return state;
  if (speaker.isHuman && state.mode === "play") return state;

  let cursor = state.discussionCursor;
  let matched = false;
  while (cursor < state.discussionQueue.length) {
    const candidate = state.players.find(
      (player) =>
        player.id === state.discussionQueue[cursor] && player.alive,
    );
    cursor += 1;
    if (!candidate) continue;
    if (candidate.isHuman && state.mode === "play") return state;
    if (candidate.id !== playerId) return state;
    matched = true;
    break;
  }
  if (!matched) return state;

  const log = createEventLog(state);
  log.push(speechDraft(state.round, "discussion", speaker, cleaned));
  return {
    ...state,
    discussionCursor: cursor,
    speakingPlayerId: speaker.id,
    thinkingPlayerId: null,
    events: log.events,
  };
}

/** The human pressed "skip": advance past their seat without a line. */
export function skipHumanDiscussionTurn(state: MafiaGameState): MafiaGameState {
  if (!isHumanDiscussionTurn(state)) return state;
  return {
    ...state,
    discussionCursor: state.discussionCursor + 1,
    speakingPlayerId: null,
    thinkingPlayerId: null,
  };
}

/** Close the discussion phase and open voting without another AI line. */
export function finishDiscussion(state: MafiaGameState): MafiaGameState {
  if (state.phase !== "discussion") return state;
  return beginVoting({ ...state, discussionCursor: state.discussionQueue.length });
}

/* -------------------------------------------------------------------------- */
/*                             Voting resolution                              */
/* -------------------------------------------------------------------------- */

function nextNightState(
  state: MafiaGameState,
  log: ReturnType<typeof createEventLog>,
  nextRound: number,
  nextStartSeatIndex: number,
  nightText: string,
): MafiaGameState {
  log.push(systemDraft(nextRound, "night", "night", nightText));
  return {
    ...state,
    phase: "night",
    round: nextRound,
    events: log.events,
    selectedTargetId: null,
    speakingPlayerId: null,
    thinkingPlayerId: null,
    lastWordsPlayerId: null,
    lastWordsReason: null,
    discussionQueue: [],
    discussionCursor: 0,
    discussionStartSeatIndex: nextStartSeatIndex,
    humanSpokeThisRound: false,
    lastNightSummary: null,
  };
}

export function resolveVotes(
  state: MafiaGameState,
  humanVoteId: string | null,
  rng: Rng = Math.random,
  aiVotes: Record<string, string> = {},
): MafiaGameState {
  if (state.phase === "game_over") return state;
  const alive = state.players.filter((p) => p.alive);
  if (alive.length === 0) return state;

  const nameOf = (playerId: string) =>
    state.players.find((p) => p.id === playerId)?.name ?? playerId;
  const seatIndex = new Map(state.players.map((p, index) => [p.id, index]));
  const bySeat = (a: string, b: string) =>
    (seatIndex.get(a) ?? 0) - (seatIndex.get(b) ?? 0);

  // Every alive player votes for one other alive player (never themself).
  const votes: Record<string, string> = {};
  const tally: Record<string, number> = {};

  for (const voter of alive) {
    const candidates = alive.filter((p) => p.id !== voter.id);
    if (candidates.length === 0) continue;

    let target: MafiaPlayer | undefined;
    if (voter.isHuman) {
      const chosen = humanVoteId
        ? candidates.find((p) => p.id === humanVoteId)
        : undefined;
      target = chosen ?? pickRandom(candidates, rng);
    } else if (
      typeof aiVotes[voter.id] === "string" &&
      candidates.some((p) => p.id === aiVotes[voter.id])
    ) {
      target = candidates.find((p) => p.id === aiVotes[voter.id]);
    } else if (voter.role === "mafia") {
      const nonMafia = candidates.filter((p) => p.role !== "mafia");
      target = pickRandom(nonMafia.length > 0 ? nonMafia : candidates, rng);
    } else if (voter.role === "detective") {
      const clues = state.detectiveClues[voter.id] ?? [];
      const knownMafia = clues
        .filter((clue) => clue.isMafia)
        .map((clue) => candidates.find((p) => p.id === clue.targetId))
        .find((p): p is MafiaPlayer => Boolean(p));
      if (knownMafia) {
        target = knownMafia;
      } else {
        const inspectedIds = new Set(clues.map((clue) => clue.targetId));
        const uninspected = candidates.filter(
          (p) => !inspectedIds.has(p.id),
        );
        target = pickRandom(
          uninspected.length > 0 ? uninspected : candidates,
          rng,
        );
      }
    } else {
      target = pickRandom(candidates, rng);
    }

    if (!target) continue;
    votes[voter.id] = target.id;
    tally[target.id] = (tally[target.id] ?? 0) + 1;
  }

  let topCount = 0;
  for (const count of Object.values(tally)) {
    if (count > topCount) topCount = count;
  }
  const topIds = Object.keys(tally)
    .filter((id) => topCount > 0 && tally[id] === topCount)
    .sort(bySeat);
  const tie = topIds.length > 1;
  const eliminatedId = !tie && topIds.length === 1 ? topIds[0] : null;

  const log = createEventLog(state);

  const summary = Object.entries(tally)
    .sort((a, b) => b[1] - a[1] || bySeat(a[0], b[0]))
    .map(([id, count]) => `${nameOf(id)} (${count})`)
    .join(" · ");
  log.push(
    systemDraft(
      state.round,
      "voting",
      "vote",
      summary
        ? `نتيجة التصويت: ${summary}.`
        : "لم يُصوّت أحد اليوم.",
    ),
  );

  // --- Tie or no votes: nobody is eliminated today ---
  if (!eliminatedId) {
    const tiedNames = topIds.map(nameOf);
    log.push(
      systemDraft(
        state.round,
        "voting",
        "vote",
        tiedNames.length > 1
          ? `تعادل في التصويت بين ${tiedNames.join(" و")} — لا يُقصى أحد اليوم.`
          : "لم يُتفق على إقصاء أحد اليوم.",
      ),
    );
    const record: MafiaVoteRecord = {
      round: state.round,
      votes,
      counts: tally,
      eliminatedId: null,
      tiedIds: topIds,
      tie,
    };
    const nextRound = state.round + 1;
    const nextStartSeatIndex = findNextAliveSeatIndex(
      state.players,
      state.discussionStartSeatIndex,
    );
    return {
      ...nextNightState(
        state,
        log,
        nextRound,
        nextStartSeatIndex,
        `لم يُتفق على إقصاء أحد… يحلّ ليل الجولة ${nextRound} من جديد.`,
      ),
      votes,
      voteCounts: tally,
      voteHistory: [...state.voteHistory, record],
    };
  }

  // --- Unique highest vote count: eliminate that player ---
  const eliminated = alive.find((p) => p.id === eliminatedId) ?? null;
  if (!eliminated) return state;

  const canReveal = state.config.revealRoleOnDeath || state.mode === "watch";
  const nextPlayers: MafiaPlayer[] = state.players.map((player) =>
    player.id === eliminated.id
      ? {
          ...player,
          alive: false,
          eliminatedRound: state.round,
          eliminatedCause: "vote" as const,
          revealedRole: canReveal ? player.role : undefined,
        }
      : player,
  );

  log.push(
    systemDraft(
      state.round,
      "last_words",
      "elimination",
      canReveal
        ? `تم إقصاء ${eliminated.name} بتصويت القرية — دوره كان: ${ROLE_LABELS[eliminated.role]}.`
        : `تم إقصاء ${eliminated.name} بتصويت القرية.`,
    ),
  );

  const record: MafiaVoteRecord = {
    round: state.round,
    votes,
    counts: tally,
    eliminatedId: eliminated.id,
    tiedIds: [],
    tie: false,
  };
  const voteHistory = [...state.voteHistory, record];

  // Immediate win check after the vote elimination: no last words when the
  // game ends right away.
  const winner = checkWinner(nextPlayers);
  if (winner) {
    log.push(
      systemDraft(
        state.round,
        "game_over",
        "verdict",
        winner === "town"
          ? "انتهت اللعبة: فوز أهل المدينة بعد القضاء على جميع أفراد المافيا."
          : "انتهت اللعبة: فوز المافيا بعد فرض سيطرتها على القرية.",
      ),
    );
    return {
      ...state,
      phase: "game_over",
      winner,
      players: nextPlayers.map((p) => ({ ...p, revealedRole: p.role })),
      events: log.events,
      votes,
      voteCounts: tally,
      voteHistory,
      selectedTargetId: null,
      speakingPlayerId: null,
      thinkingPlayerId: null,
      lastWordsPlayerId: null,
      lastWordsReason: null,
    };
  }

  return {
    ...state,
    phase: "last_words",
    players: nextPlayers,
    events: log.events,
    votes,
    voteCounts: tally,
    voteHistory,
    selectedTargetId: null,
    speakingPlayerId: eliminated.id,
    thinkingPlayerId: null,
    lastWordsPlayerId: eliminated.id,
    lastWordsReason: "vote",
  };
}

/* -------------------------------------------------------------------------- */
/*                          Last words & next day                             */
/* -------------------------------------------------------------------------- */

/** Record the AI departing player's closing line before the phase moves on. */
export function submitAiLastWords(
  state: MafiaGameState,
  playerId: string,
  text: string,
): MafiaGameState {
  const cleaned = clampText(text, 320);
  if (!cleaned || state.phase !== "last_words") return state;
  if (state.lastWordsPlayerId !== playerId) return state;
  const departed = state.players.find((player) => player.id === playerId);
  if (!departed) return state;
  if (departed.isHuman && state.mode === "play") return state;
  const alreadyLogged = state.events.some(
    (event) =>
      event.kind === "last_words" &&
      event.round === state.round &&
      event.speakerId === departed.id,
  );
  if (alreadyLogged) return state;

  const log = createEventLog(state);
  log.push(
    speechDraft(
      state.round,
      "last_words",
      departed,
      cleaned,
      "last_words",
    ),
  );
  return {
    ...state,
    events: log.events,
    speakingPlayerId: departed.id,
    thinkingPlayerId: null,
  };
}

export function finishLastWords(
  state: MafiaGameState,
  lastWordsText?: string | null,
): MafiaGameState {
  if (state.phase === "game_over") return state;

  const departed = state.lastWordsPlayerId
    ? state.players.find((p) => p.id === state.lastWordsPlayerId) ?? null
    : null;
  const log = createEventLog(state);
  if (departed) {
    const alreadyLogged = state.events.some(
      (event) =>
        event.kind === "last_words" &&
        event.round === state.round &&
        event.speakerId === departed.id,
    );
    const provided = lastWordsText ? clampText(lastWordsText, 320) : "";
    if (!alreadyLogged) {
      log.push(
        speechDraft(
          state.round,
          "last_words",
          departed,
          provided || getLastWordsText(departed),
          "last_words",
        ),
      );
    }
  }

  // Safety net: the winner is normally checked right after the elimination.
  const winner = checkWinner(state.players);
  if (winner) {
    log.push(
      systemDraft(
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
      events: log.events,
      speakingPlayerId: null,
      thinkingPlayerId: null,
      lastWordsPlayerId: null,
      lastWordsReason: null,
    };
  }

  const nextRound = state.round + 1;
  const nextStartSeatIndex = findNextAliveSeatIndex(
    state.players,
    state.discussionStartSeatIndex,
  );
  return {
    ...nextNightState(
      state,
      log,
      nextRound,
      nextStartSeatIndex,
      `حلّ ليل الجولة ${nextRound}… تغمض القرية عيونها من جديد.`,
    ),
    votes: {},
    voteCounts: {},
  };
}

/* -------------------------------------------------------------------------- */
/*                         Visibility / role secrecy                          */
/* -------------------------------------------------------------------------- */

/** Role visible to a given viewer (or to the omniscient Watch/Game-Over view). */
export function getVisibleRoleForPlayer(
  state: MafiaGameState,
  viewerId: string | null,
  targetId: string,
): MafiaRole | null {
  const target = state.players.find((p) => p.id === targetId);
  if (!target) return null;
  if (state.phase === "game_over" || state.mode === "watch") return target.role;
  const viewer = viewerId
    ? state.players.find((p) => p.id === viewerId) ?? null
    : null;
  if (viewer && viewer.id === target.id) return target.role;
  if (viewer?.role === "mafia" && target.role === "mafia") return target.role;
  if (!target.alive && state.config.revealRoleOnDeath) return target.role;
  return null;
}

export interface VisiblePlayer {
  id: string;
  name: string;
  /** Public table persona; safe for every viewer. */
  dialect: string;
  style: string;
  isHuman: boolean;
  alive: boolean;
  /** Only set when this viewer is allowed to know it. */
  role: MafiaRole | null;
  eliminatedRound?: number;
  eliminatedCause?: "night" | "vote";
}

/**
 * Everything one player is legally allowed to know. Stage 4 AI prompts should
 * read only this object (never the raw game state).
 */
export interface VisibleGameContext {
  viewerId: string;
  viewerRole: MafiaRole | null;
  mode: MafiaMode;
  phase: MafiaPhase;
  round: number;
  config: MafiaGameConfig;
  players: VisiblePlayer[];
  alivePlayerIds: string[];
  /** Public log (no private inspection results or secret role notices). */
  publicEvents: MafiaEvent[];
  /** Private events owned by this viewer only. */
  privateEvents: MafiaEvent[];
  /** Public discussion lines and last words. */
  transcript: MafiaEvent[];
  /** Every resolved day vote (including ties with no elimination). */
  voteHistory: MafiaVoteRecord[];
  /** Public morning outcome: who died and whether the attack was stopped. */
  publicNightSummary: { eliminatedId: string | null; saved: boolean } | null;
  /** Mafia only: fellow mafia teammates (with their roles). */
  mafiaTeammates: VisiblePlayer[];
  /** Mafia only: last night's chosen victim. */
  mafiaTargetId: string | null;
  /** Detective only: their own inspection clue history. */
  detectiveClues: MafiaDetectiveClue[];
  /** Doctor only: the player protected on the previous night. */
  lastProtectedId: string | null;
}

export function getVisibleGameContext(
  state: MafiaGameState,
  playerId: string,
): VisibleGameContext {
  const viewer = state.players.find((p) => p.id === playerId) ?? null;
  const viewerRole = viewer?.role ?? null;
  const omniscient = state.phase === "game_over" || state.mode === "watch";
  const revealDeadRoles = omniscient || state.config.revealRoleOnDeath;
  const teammateIds = new Set(
    viewerRole === "mafia"
      ? state.players
          .filter((p) => p.role === "mafia" && p.id !== playerId)
          .map((p) => p.id)
      : [],
  );

  const toVisible = (player: MafiaPlayer, forceRole = false): VisiblePlayer => {
    const roleKnown =
      forceRole ||
      omniscient ||
      (viewer !== null && player.id === viewer.id) ||
      teammateIds.has(player.id) ||
      (!player.alive && revealDeadRoles);
    const visible: VisiblePlayer = {
      id: player.id,
      name: player.name,
      dialect: player.dialect,
      style: player.style,
      isHuman: player.isHuman,
      alive: player.alive,
      role: roleKnown ? player.role : null,
    };
    if (player.eliminatedRound !== undefined) {
      visible.eliminatedRound = player.eliminatedRound;
    }
    if (player.eliminatedCause !== undefined) {
      visible.eliminatedCause = player.eliminatedCause;
    }
    return visible;
  };

  const publicEvents = getPublicEvents(state);
  const privateEvents = state.events.filter(
    (event) => event.visibility === "private" && event.ownerId === playerId,
  );
  const transcript = publicEvents.filter(
    (event) => event.kind === "speech" || event.kind === "last_words",
  );

  const mafiaTeammates =
    viewerRole === "mafia"
      ? state.players
          .filter((p) => p.role === "mafia" && p.id !== playerId)
          .map((p) => toVisible(p, true))
      : [];

  const detectiveClues =
    viewerRole === "detective"
      ? (state.detectiveClues[playerId] ?? []).map((clue) => ({ ...clue }))
      : [];

  const lastProtectedId =
    viewerRole === "doctor" ? state.lastProtectedId : null;
  const mafiaTargetId =
    viewerRole === "mafia"
      ? (state.lastNightSummary?.targetedId ?? null)
      : null;
  const publicNightSummary = state.lastNightSummary
    ? {
        eliminatedId: state.lastNightSummary.eliminatedId,
        saved: state.lastNightSummary.saved,
      }
    : null;

  return {
    viewerId: playerId,
    viewerRole,
    mode: state.mode,
    phase: state.phase,
    round: state.round,
    config: { ...state.config },
    players: state.players.map((p) => toVisible(p)),
    alivePlayerIds: state.players.filter((p) => p.alive).map((p) => p.id),
    publicEvents: publicEvents.map((event) => ({ ...event })),
    privateEvents: privateEvents.map((event) => ({ ...event })),
    transcript: transcript.map((event) => ({ ...event })),
    voteHistory: state.voteHistory.map((record) => ({
      ...record,
      votes: { ...record.votes },
      counts: { ...record.counts },
      tiedIds: [...record.tiedIds],
    })),
    publicNightSummary,
    mafiaTeammates,
    mafiaTargetId,
    detectiveClues,
    lastProtectedId,
  };
}
