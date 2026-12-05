import { z } from "zod";

export const MAX_TURNS_PER_EPISODE = 6;
export const MAX_USER_MESSAGE_LENGTH = 150;
export const INITIAL_AFFINITY = 50;
export const MIN_AFFINITY = 0;
export const MAX_AFFINITY = 100;
export const MIN_AFFINITY_DELTA = -50;
export const NORMAL_MIN_AFFINITY_DELTA = -15;
export const MAX_AFFINITY_DELTA = 15;
export const MILD_BOUNDARY_DELTA = -20;
export const FORCED_EXIT_DELTA = -50;
export const EARLY_MATCH_MIN_TURN = 4;
export const EARLY_MATCH_MAX_TURN = 5;
export const EARLY_MATCH_BONUS_OVER_PASS = 25;
export const MAX_INNER_THOUGHT_LENGTH = 25;
export const MAX_FORCED_EXIT_THOUGHT_LENGTH = 20;

export const EndingTypeSchema = z.enum([
  "NORMAL_END",
  "FORCED_EXIT",
  "EARLY_MATCH",
]);
export type EndingType = z.infer<typeof EndingTypeSchema>;

export const EndingTierSchema = z.enum([
  "SECRET",
  "TRUE",
  "NORMAL",
  "SOME",
  "FRIEND",
  "BAD",
  "SOLO",
]);
export type EndingTier = z.infer<typeof EndingTierSchema>;

export const EndingEpilogueSchema = z.object({
  afterHoursText: z.string().min(1).max(260),
  afterHoursTime: z.string().min(1).max(32),
  epilogueStory: z.string().min(1).max(420),
});
export type EndingEpilogue = z.infer<typeof EndingEpilogueSchema>;

export const BoundaryLevelSchema = z.enum(["none", "warning", "forced_exit"]);
export type BoundaryLevel = z.infer<typeof BoundaryLevelSchema>;

export const EpisodeNumberSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type EpisodeNumber = z.infer<typeof EpisodeNumberSchema>;

export const MoodSignalSchema = z.enum([
  "cool",
  "neutral",
  "warm",
  "flutter",
  "deep",
]);
export type MoodSignal = z.infer<typeof MoodSignalSchema>;

export const DatingHistoryItemSchema = z.object({
  role: z.enum(["model", "user"]),
  text: z.string().min(1).max(2000),
  turnThought: z.string().max(120).optional(),
});
export type DatingHistoryItem = z.infer<typeof DatingHistoryItemSchema>;

export const DatingSessionSchema = z.object({
  analyticsRunId: z.string().max(64).optional(),
  characterId: z.string().min(1).max(64),
  episode: EpisodeNumberSchema,
  turn: z.number().int().min(0).max(MAX_TURNS_PER_EPISODE),
  affinity: z.number().min(MIN_AFFINITY).max(MAX_AFFINITY),
  memorySummary: z.string().max(1500).default(""),
  warningCount: z.number().int().min(0).max(10).optional().default(0),
  isForcedExit: z.boolean().optional().default(false),
  isCharacterRevealed: z.boolean().optional().default(false),
  endingType: EndingTypeSchema.nullable().optional().default(null),
  history: z.array(DatingHistoryItemSchema).max(30).default([]),
});
export type DatingSession = z.infer<typeof DatingSessionSchema>;

export const ResultCardSchema = z.object({
  revealProof: z.string().max(2000).optional(),
  episode: EpisodeNumberSchema,
  endingType: EndingTypeSchema,
  endingTier: EndingTierSchema.optional(),
  endingCode: z.string().max(64).optional(),
  endingTitle: z.string().max(80).optional(),
  endingSubtitle: z.string().max(140).optional(),
  epilogue: EndingEpilogueSchema.optional(),
  innerThought: z.string().min(1).max(60),
  rememberedPoint: z.string().min(1).max(160),
  highlightReason: z.string().min(1).max(160),
  finalAffinity: z.number().int().min(MIN_AFFINITY).max(MAX_AFFINITY),
  matched: z.boolean(),
  passScore: z.number().int().min(0).max(100),
  characterAccepted: z.boolean(),
  userWantsNextDate: z.boolean(),
  isFinalCouple: z.boolean(),
  isForcedExit: z.boolean().optional().default(false),
  isCharacterRevealed: z.boolean().optional().default(false),
  retryHint: z.string().max(200).optional(),
  characterId: z.string().min(1),
  characterName: z.string().min(1),
  episodeTitle: z.string().min(1),
  createdAt: z.string().optional(),
});
export type ResultCard = z.infer<typeof ResultCardSchema>;

export const DatingChatRequestSchema = z.object({
  message: z
    .string()
    .max(MAX_USER_MESSAGE_LENGTH, {
      message: `메시지는 ${MAX_USER_MESSAGE_LENGTH}자 이내로 입력해 주세요.`,
    })
    .optional()
    .default(""),
  userWantsNextDate: z.boolean().optional().default(false),
  unlockedHiddenEnding: z.boolean().optional().default(false),
  action: z.enum(["chat", "final_choice"]).optional(),
  demoMode: z.boolean().optional().default(false),
  pendingCard: ResultCardSchema.nullable().optional(),
  session: DatingSessionSchema,
});
export type DatingChatRequest = z.infer<typeof DatingChatRequestSchema>;

export const DatingChatResponseSchema = z.object({
  reply: z.string(),
  turn: z.number().int().min(0).max(MAX_TURNS_PER_EPISODE),
  maxTurns: z.literal(MAX_TURNS_PER_EPISODE),
  affinity: z.number().int().min(MIN_AFFINITY).max(MAX_AFFINITY),
  affinityDelta: z
    .number()
    .int()
    .min(MIN_AFFINITY_DELTA)
    .max(MAX_AFFINITY_DELTA),
  moodSignal: MoodSignalSchema,
  isEpisodeEnd: z.boolean(),
  endingType: EndingTypeSchema.nullable(),
  isForcedExit: z.boolean(),
  boundaryLevel: BoundaryLevelSchema,
  warningCount: z.number().int().min(0).max(10),
  isMatched: z.boolean().nullable(),
  isCharacterRevealed: z.boolean(),
  nextEpisode: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  updatedMemorySummary: z.string(),
  extractedMemory: z.string().optional(),
  turnThought: z.string().max(120).optional(),
  suggestedReplies: z.array(z.string().max(120)).max(3).optional(),
  resultCard: ResultCardSchema.nullable(),
});
export type DatingChatResponse = z.infer<typeof DatingChatResponseSchema>;

export interface EpisodeScenario {
  episode: EpisodeNumber;
  stageTag: string; // e.g., "[블라인드]", "[대면 공개]", "[대면 심화]"
  title: string;
  subtitle: string;
  location: string;
  timeAndWeather: string;
  passScore: number;
  ambientGradient: string;
  accentColor: string;
  missionSummary: string;
  missions: string[];
  defaultOpening: string;
  starterSuggestions: string[];
  memoryDirective: string;
  endingCue: string;
}

export interface CharacterSecretEnding {
  code: string;
  title: string;
  subtitle: string;
  unlockHint: string;
  epilogueSceneCue: string;
}

export interface DatingCharacter {
  id: string;
  name: string;
  age: number;
  job: string;
  mbti: string;
  portraitUrl: string;
  blindPortraitUrl: string;
  fallbackPortraitUrl: string;
  accentHex: string;
  badgeLabel: string;
  // v2.0 Blind-to-Reveal fields
  silhouetteLabel: string;
  sensoryHints: [string, string, string];
  revealGreeting: string;
  revealVisualNote: string;
  keywords: string[];
  firstImpression: string;
  introQuote: string;
  speechRule: string;
  personalityDetail: string;
  voiceSamples?: string[];
  flirtingStyle?: string;
  secretEnding?: CharacterSecretEnding;
  affinityUpCriteria: string;
  affinityDownCriteria: string;
  episodes: [EpisodeScenario, EpisodeScenario, EpisodeScenario];
}

export interface CharacterProgress {
  characterId: string;
  isRevealed: boolean;
  unlockedHiddenEnding: boolean;
  unlockedEpisode: EpisodeNumber;
  completedEpisodes: EpisodeNumber[];
  isFinalCouple: boolean;
  isOnHold?: boolean;
  isEnded?: boolean;
  carriedAffinity: number;
  memorySummary: string;
  episodeLogs?: Partial<Record<EpisodeNumber, DatingHistoryItem[]>>;
  switchedFromName?: string | null;
  activeSession: DatingSession | null;
  // Snapshot of turn history before turn 5 for Time-Leap rescue
  timeLeapSnapshot: DatingSession | null;
  pendingResultCard: ResultCard | null;
  finalizedResultCard: ResultCard | null;
}

export interface UnchosenReaction {
  characterId: string;
  characterName: string;
  line: string;
  wasRevealed: boolean;
}

export interface SeasonFinalResult {
  chosenCharacterId: string | null;
  chosenCharacterName: string | null;
  endingTier: EndingTier;
  endingTitle: string;
  endingSubtitle: string;
  finalSpeech: string;
  epilogue: EndingEpilogue;
  unchosenReactions: UnchosenReaction[];
  resultCard: ResultCard | null;
  decidedAt: string;
}

export interface RivalPingEvent {
  rivalCharacterId: string;
  rivalCharacterName: string;
  message: string;
  sentTime: string;
  fromPartnerId: string;
  fromPartnerName: string;
}

export const DatingNovelChapterSchema = z.object({
  chapterNumber: z.number().int().min(1).max(6),
  tag: z.string().min(1).max(60),
  title: z.string().min(1).max(100),
  pov: z.enum(["third", "male_lead"]),
  paragraphs: z.array(z.string().min(1).max(1200)).min(2).max(10),
  quoteHighlight: z.string().min(1).max(200),
  illustrationPrompt: z.string().min(4).max(600),
  illustrationCaption: z.string().min(1).max(160),
  illustrationUrl: z.string().nullable().optional(),
});
export type DatingNovelChapter = z.infer<typeof DatingNovelChapterSchema>;

export const DatingNovelBookSchema = z.object({
  id: z.string().min(1).max(80),
  characterId: z.string().min(1).max(64),
  characterName: z.string().min(1).max(40),
  bookTitle: z.string().min(1).max(100),
  subtitle: z.string().min(1).max(140),
  logline: z.string().min(1).max(260),
  endingTier: EndingTierSchema,
  endingTitle: z.string().min(1).max(100),
  hadSwitchTwist: z.boolean().optional().default(false),
  tags: z.array(z.string().min(1).max(32)).min(1).max(6),
  chapters: z.array(DatingNovelChapterSchema).min(3).max(5),
  authorNote: z.string().min(1).max(240),
  createdAt: z.string(),
});
export type DatingNovelBook = z.infer<typeof DatingNovelBookSchema>;

export interface DatingStoreState {
  legacyRevealIds?: string[];
  legacyRevealOwnerId?: string;
  version: 2;
  selectedCharacterId: string;
  chosenPartnerId?: string | null;
  hasSwitchedPartner?: boolean;
  rivalPingTriggered?: boolean;
  pendingRivalPing?: RivalPingEvent | null;
  demoMode: boolean;
  progressByCharacter: Record<string, CharacterProgress>;
  resultArchive: ResultCard[];
  novelBooks?: DatingNovelBook[];
  seasonFinalResult?: SeasonFinalResult | null;
}
