import { z } from "zod";
import { PersonaSchema, type MoodKey } from "./persona";
import { EpisodeScenarioSchema } from "./scenarios";

export const EXPRESSIONS = [
  "neutral",
  "smile",
  "playful",
  "shy",
  "serious",
] as const;
export type ExpressionId = (typeof EXPRESSIONS)[number];
export const EXPRESSION_LABELS: Record<ExpressionId, string> = {
  neutral: "기본",
  smile: "미소",
  playful: "장난",
  shy: "수줍음",
  serious: "진지함",
};
export const MOOD_EXPRESSION: Record<MoodKey, ExpressionId> = {
  calm: "neutral",
  warm: "smile",
  playful: "playful",
  shy: "shy",
  serious: "serious",
  surprised: "neutral",
};
export const ImageSchema = z
  .string()
  .refine(
    (v) =>
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ||
      v === "/sample-character.webp",
    "지원하지 않는 이미지입니다.",
  );
export const MessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  mood: z
    .enum(["calm", "warm", "playful", "shy", "serious", "surprised"])
    .optional(),
  affectionDelta: z.number().min(-2).max(3).optional(),
  status: z.enum(["streaming", "complete", "interrupted"]).optional(),
  nextChoices: z.array(z.string()).max(3).optional(),
});
export const EventTypes = [
  "first_meeting",
  "secret",
  "promise",
  "conflict",
  "reconciliation",
  "other",
] as const;
export const EVENT_LABELS: Record<(typeof EventTypes)[number], string> = {
  first_meeting: "첫 만남",
  secret: "비밀 공개",
  promise: "약속",
  conflict: "갈등",
  reconciliation: "화해",
  other: "기타",
};
export const DraftSchema = z.object({
  title: z.string().min(1).max(40),
  summary: z.string().max(300),
  eventType: z.enum(EventTypes),
  sourceMessageIds: z.array(z.string()).min(1),
});
export type CardDraft = z.infer<typeof DraftSchema>;
export const CardSchema = DraftSchema.extend({
  id: z.string(),
  sessionId: z.string(),
  personaVersion: z.number(),
  personaSnapshot: PersonaSchema,
  referenceImage: ImageSchema,
  sourceMessagesSnapshot: z.array(MessageSchema),
  quote: z
    .object({
      messageId: z.string(),
      start: z.number().int().nonnegative(),
      end: z.number().int().nonnegative(),
      text: z.string(),
    })
    .optional(),
  origin: z.enum(["manual", "suggested"]),
  image: ImageSchema.optional(),
  candidate: ImageSchema.optional(),
  imageStatus: z.enum(["idle", "generating", "ready", "failed"]),
  error: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SceneCard = z.infer<typeof CardSchema>;
export const ExpressionSchema = z.object({
  image: ImageSchema.optional(),
  candidate: ImageSchema.optional(),
  status: z.enum(["idle", "generating", "ready", "failed"]),
  error: z.string().optional(),
});
export type ExpressionSet = Partial<
  Record<ExpressionId, z.infer<typeof ExpressionSchema>>
>;
const IllustrationSchema = z.object({
  enabled: z.boolean(),
  imageUrl: ImageSchema.nullable(),
  caption: z.string(),
  imagePrompt: z.string(),
  aspectRatio: z.enum(["16:9", "4:3", "3:4", "1:1"]),
  filter: z.enum(["none", "warm-sun", "cool-dusk", "cinematic", "mono-memory"]),
});
export const StoredNovelSchema = z.object({
  seriesTitle: z.string(),
  episodeNumber: z.string(),
  episodeTitle: z.string(),
  logline: z.string(),
  tags: z.array(z.string()),
  cover: z.object({
    imageUrl: ImageSchema,
    filter: IllustrationSchema.shape.filter,
  }),
  scenes: z.array(
    z.object({
      id: z.string(),
      subheading: z.string(),
      paragraphs: z.array(z.string()),
      mood: z.string(),
      sourceMessageIds: z.array(z.string()).optional(),
      cardId: z.string().optional(),
      illustration: IllustrationSchema,
    }),
  ),
  epilogueTeaser: z.string(),
});
export const RomanceAppointmentSchema = z.object({
  when: z.string().min(1).max(80),
  where: z.string().min(1).max(120),
  note: z.string().max(200).optional(),
  context: z.enum(["meal", "drink", "culture", "walk", "cafe"]).optional(),
});
export type RomanceAppointment = z.infer<typeof RomanceAppointmentSchema>;

export const RomanceToneSchema = z.enum([
  "contract",
  "memo",
  "fate",
  "bold",
  "slip",
  "warm",
  "playful",
]);
export type RomanceTone = z.infer<typeof RomanceToneSchema>;

export const RomancePhaseSchema = z.enum([
  "opening",
  "conversation",
  "negotiation",
  "incident",
  "reaction",
  "invitation",
  "defer",
  "planning",
  "promised",
  "meeting",
  "ended",
]);
export type RomancePhase = z.infer<typeof RomancePhaseSchema>;

export const BeatRecordSchema = z.object({
  beatId: z.string(),
  status: z.enum(["pending", "reached", "skipped"]),
  sourceMessageIds: z.array(z.string()),
  confirmedFacts: z.array(z.string()),
});
export type BeatRecord = z.infer<typeof BeatRecordSchema>;

export const RelationNotesSchema = z.object({
  contractStatus: z.enum(["proposed", "agreed", "withdrawn", "ended"]),
  userStance: z.enum([
    "playful",
    "negotiating",
    "guarded",
    "supportive",
    "unknown",
  ]),
  boundaries: z.array(z.string()),
  tastes: z.array(z.string()),
  highlights: z.array(z.string()),
  sourceFacts: z.array(z.string().max(160)).max(8).optional(),
  responsePreferences: z.array(z.string().max(160)).max(8).optional(),
  meetingPreference: z.enum(["open", "deferred"]).optional(),
  commitments: z.array(z.object({
    text: z.string().max(160),
    status: z.enum(["proposed", "agreed", "cancelled", "resolved"]),
    evidence: z.string().max(500),
  })).max(8).optional(),
  plans: z.array(z.string().max(160)).max(8).optional(),
  openThreads: z.array(z.string().max(160)).max(8).optional(),
});
export type RelationNotes = z.infer<typeof RelationNotesSchema>;

export const RomanceStorySchema = z.object({
  contentId: z.string().optional(),
  contentVersion: z.number().int().min(1).optional(),
  episode: z.number().int().min(1),
  status: z.enum(["writing", "arranging", "promised", "meeting", "paused", "ended"]),
  pauseReason: z.enum(["manual", "farewell"]).optional(),
  phase: RomancePhaseSchema.optional(),
  revealed: z.boolean(),
  tone: RomanceToneSchema,
  mode: z.enum(["live", "demo"]),
  atmosphere: z.enum(["warm", "tense"]).optional(),
  proposedAppointment: RomanceAppointmentSchema.optional(),
  appointment: RomanceAppointmentSchema.optional(),
  beatRecords: z.array(BeatRecordSchema).optional(),
  relationNotes: RelationNotesSchema.optional(),
  invitationMessageId: z.string().optional(),
  reasonSourceMessageIds: z.array(z.string()).optional(),
  deferTurnsRemaining: z.number().int().min(0).optional(),
  chapters: z.array(z.object({
    number: z.number().int().min(1),
    decision: z.enum(["meet", "part", "pause"]),
    atmosphere: z.enum(["warm", "tense"]).optional(),
    appointment: RomanceAppointmentSchema.optional(),
    novelPolished: z.boolean().optional(),
    beatRecords: z.array(BeatRecordSchema).optional(),
    relationNotes: RelationNotesSchema.optional(),
    invitationMessageId: z.string().optional(),
    reasonSourceMessageIds: z.array(z.string()).optional(),
    messages: z.array(MessageSchema),
    novel: StoredNovelSchema,
    createdAt: z.string(),
  })),
});
export type RomanceStory = z.infer<typeof RomanceStorySchema>;

export const StudioSchema = z.object({
  version: z.literal(1),
  sessionId: z.string(),
  personaVersion: z.number(),
  stage: z.enum(["upload", "editor", "chat", "novel"]),
  persona: PersonaSchema.nullable(),
  imageUrl: ImageSchema,
  messages: z.array(MessageSchema),
  novel: StoredNovelSchema.nullable(),
  expressions: z.record(z.enum(EXPRESSIONS), ExpressionSchema),
  cards: z.array(CardSchema),
  recommendations: z.boolean(),
  evaluatedIds: z.array(z.string()),
  dismissed: z.array(
    z.object({
      sessionId: z.string(),
      eventType: z.enum(EventTypes),
      sourceMessageIds: z.array(z.string()),
    }),
  ),
  suggestion: DraftSchema.nullable(),
  activeScenario: EpisodeScenarioSchema.nullable().optional(),
  demoMode: z.boolean().optional(),
  story: RomanceStorySchema.optional(),
  storyArchive: z.array(z.object({
    id: z.string(),
    persona: PersonaSchema,
    imageUrl: ImageSchema,
    story: RomanceStorySchema,
    messages: z.array(MessageSchema),
  })).optional(),
});
export type Studio = z.infer<typeof StudioSchema>;
export function emptyStudio(): Studio {
  return {
    version: 1,
    sessionId: crypto.randomUUID(),
    personaVersion: 1,
    stage: "upload",
    persona: null,
    imageUrl: "/sample-character.webp",
    messages: [],
    novel: null,
    expressions: {},
    cards: [],
    recommendations: true,
    evaluatedIds: [],
    dismissed: [],
    suggestion: null,
    activeScenario: null,
    demoMode: false,
  };
}
export interface RecoveryReport {
  interruptedMessages: number;
  interruptedExpressions: number;
  interruptedCards: number;
  detachedSceneCardLinks: number;
}

export function recoverStudioWithReport(input: unknown): {
  studio: Studio;
  report: RecoveryReport;
} {
  const state = StudioSchema.parse(input);
  const report: RecoveryReport = {
    interruptedMessages: 0,
    interruptedExpressions: 0,
    interruptedCards: 0,
    detachedSceneCardLinks: 0,
  };
  state.messages = state.messages.map((m) => {
    if (m.status === "streaming") {
      report.interruptedMessages += 1;
      return { ...m, status: "interrupted", affectionDelta: undefined };
    }
    return m;
  });
  for (const item of Object.values(state.expressions)) {
    if (item && item.status === "generating") {
      item.status = "failed";
      item.error = "생성이 중단됐어요. 다시 시도해 주세요.";
      report.interruptedExpressions += 1;
    }
  }
  for (const card of state.cards) {
    if (card.imageStatus === "generating") {
      card.imageStatus = "failed";
      card.error = "생성이 중단됐어요. 다시 시도해 주세요.";
      report.interruptedCards += 1;
    }
    if (
      !card.sourceMessageIds.every((id) =>
        card.sourceMessagesSnapshot.some((m) => m.id === id),
      )
    )
      throw new Error("카드 원문 연결이 올바르지 않습니다.");
    if (card.quote) {
      const q = card.quote;
      const m = card.sourceMessagesSnapshot.find((m) => m.id === q.messageId);
      if (!m || q.end <= q.start || m.content.slice(q.start, q.end) !== q.text)
        throw new Error("카드 인용문이 원문과 다릅니다.");
    }
  }
  if (state.novel) {
    const validCardIds = new Set(state.cards.map((c) => c.id));
    state.novel = {
      ...state.novel,
      scenes: state.novel.scenes.map((scene) => {
        if (scene.cardId && !validCardIds.has(scene.cardId)) {
          report.detachedSceneCardLinks += 1;
          return { ...scene, cardId: undefined };
        }
        return scene;
      }),
    };
  }
  return { studio: state, report };
}

export function recoverStudio(input: unknown): Studio {
  return recoverStudioWithReport(input).studio;
}

/**
 * Computes affection by applying each completed assistant message's delta at most once
 * (keyed strictly by message ID). Streaming and interrupted messages are excluded.
 */
export function computeAffection(
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    affectionDelta?: number;
    status?: "streaming" | "complete" | "interrupted";
  }>,
  base = 35,
): number {
  const appliedIds = new Set<string>();
  let total = base;
  for (const msg of messages) {
    if (msg.role !== "assistant") continue;
    if (msg.status === "streaming" || msg.status === "interrupted") continue;
    if (appliedIds.has(msg.id)) continue;
    appliedIds.add(msg.id);
    if (typeof msg.affectionDelta === "number" && !Number.isNaN(msg.affectionDelta)) {
      const clamped = Math.max(-2, Math.min(3, msg.affectionDelta));
      total = Math.max(0, Math.min(100, total + clamped));
    }
  }
  return total;
}

export function getMoodStats(
  messages: Array<{
    role: "user" | "assistant";
    mood?: MoodKey;
    status?: "streaming" | "complete" | "interrupted";
  }>,
): { total: number; counts: Record<MoodKey, number>; surprisedFallbackCount: number } {
  const counts: Record<MoodKey, number> = {
    calm: 0,
    playful: 0,
    warm: 0,
    shy: 0,
    serious: 0,
    surprised: 0,
  };
  let total = 0;
  for (const msg of messages) {
    if (
      msg.role === "assistant" &&
      msg.mood &&
      msg.status !== "streaming" &&
      msg.status !== "interrupted"
    ) {
      counts[msg.mood] += 1;
      total += 1;
    }
  }
  return { total, counts, surprisedFallbackCount: counts.surprised };
}
export function isDuplicate(
  draft: CardDraft,
  sessionId: string,
  items: Array<{
    sessionId: string;
    eventType: string;
    sourceMessageIds: string[];
  }>,
) {
  return items.some(
    (c) =>
      c.sessionId === sessionId &&
      c.eventType === draft.eventType &&
      c.sourceMessageIds.some((id) => draft.sourceMessageIds.includes(id)),
  );
}
