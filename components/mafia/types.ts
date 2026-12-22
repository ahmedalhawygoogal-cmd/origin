/**
 * Shared Mafia types. Game domain types live in the pure engine so both the
 * UI and the engine use one source of truth.
 */
export type {
  MafiaAvatarShape,
  MafiaCastMember,
  MafiaDetectiveClue,
  MafiaDiscussionRounds,
  MafiaEvent,
  MafiaEventKind,
  MafiaEventVisibility,
  MafiaGameConfig,
  MafiaGameState,
  MafiaLanguageMode,
  MafiaMode,
  MafiaNightSummary,
  MafiaPersona,
  MafiaPhase,
  MafiaPlayer,
  MafiaPlayerCount,
  MafiaPreferredRole,
  MafiaRole,
  MafiaVoteRecord,
  MafiaWinner,
  VisibleGameContext,
  VisiblePlayer,
} from "@/lib/mafia/engine";
