export type MafiaMode = "play" | "watch";

export type MafiaPlayerCount = 6 | 7;

export type MafiaRole = "mafia" | "detective" | "doctor" | "villager";

export type MafiaPreferredRole = "random" | MafiaRole;

export type MafiaDiscussionRounds = 2 | 3 | 4;

export type MafiaLanguageMode = "dialects" | "fusha" | "english";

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

export interface MafiaPersona {
  id: string;
  name: string;
  dialect: string;
  style: string;
  avatarColor: string;
  avatarTint: string;
  avatarShape: MafiaAvatarShape;
}

export interface MafiaPlayer {
  id: string;
  name: string;
  isHuman: boolean;
  dialect: string;
  style: string;
  avatarColor: string;
  avatarTint: string;
  avatarShape: MafiaAvatarShape;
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
  | "verdict";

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
}

export interface MafiaNightSummary {
  targetedId: string | null;
  saved: boolean;
  eliminatedId: string | null;
  detectiveTargetId: string | null;
  detectiveFoundMafia: boolean | null;
}

export interface MafiaDetectiveClue {
  targetName: string;
  isMafia: boolean;
  round: number;
}

export interface MafiaGameState {
  config: MafiaGameConfig;
  mode: MafiaMode;
  playerCount: MafiaPlayerCount;
  phase: MafiaPhase;
  round: number;
  players: MafiaPlayer[];
  events: MafiaEvent[];
  selectedTargetId: string | null;
  speakingPlayerId: string | null;
  thinkingPlayerId?: string | null;
  discussionQueue: string[];
  discussionCursor: number;
  humanSpokeThisRound: boolean;
  votes: Record<string, string>;
  voteCounts?: Record<string, number>;
  lastNightSummary: MafiaNightSummary | null;
  lastWordsPlayerId: string | null;
  lastWordsReason: "night" | "vote" | null;
  winner: MafiaWinner;
  /** Detective's private discoveries during Play mode */
  detectiveNotes: Record<string, boolean>;
  detectiveClue?: MafiaDetectiveClue | null;
}

/**
 * Stage 2 integration contract:
 * Swap local mock helpers in `mock-data.ts` with async API adapters matching
 * these transitions without needing to refactor the UI components.
 */
export interface MafiaTurnAdapter {
  createMatch: (config: MafiaGameConfig) => MafiaGameState;
  resolveNight: (state: MafiaGameState, humanTargetId: string | null) => MafiaGameState;
  advanceDiscussion: (state: MafiaGameState) => MafiaGameState;
  submitHumanMessage: (state: MafiaGameState, text: string) => MafiaGameState;
  resolveVotes: (state: MafiaGameState, humanVoteId: string | null) => MafiaGameState;
  finishLastWords: (state: MafiaGameState) => MafiaGameState;
}
