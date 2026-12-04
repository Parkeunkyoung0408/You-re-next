import { signMatchResult } from "@/lib/revealServer";
import { NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { z } from "zod";
import {
  aiClient,
  apiError,
  generateContentWithRetry,
  readRequest,
} from "@/lib/aiServer";
import { verifyPaidFeatureAccess } from "@/lib/entitlements";
import { getCharacterById, getEpisodeScenario } from "@/lib/dating/characters";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import {
  applyAffinity,
  buildDatingSystemPrompt,
  buildDemoDatingTurn,
  buildEndingEpiloguePrompt,
  buildForcedExitResultCard,
  clampAffinityDelta,
  compressMemorySummary,
  computeMoodSignal,
  evaluateFinalChoice,
  isEligibleForEarlyMatch,
  resolveEndingBranch,
} from "@/lib/dating/engine";
import {
  BoundaryLevelSchema,
  DatingChatRequestSchema,
  EndingEpilogueSchema,
  MAX_TURNS_PER_EPISODE,
  type BoundaryLevel,
  type DatingCharacter,
  type DatingChatResponse,
  type DatingHistoryItem,
  type EndingEpilogue,
  type EndingTier,
  type EpisodeNumber,
} from "@/lib/dating/types";

const geminiDatingTurnSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        "캐릭터의 소개팅 대사(2~4문장). 현실 2030 구어체 존댓말, 면접식 Q&A 금지, 이모티콘 금지, 생동감 있는 행동 지문 ( ) 1회 포함. 1화 블라인드 중엔 자신의 얼굴 묘사 금지. 시스템 경고문·AI 메타 발언 절대 금지.",
    },
    turnThought: {
      type: Type.STRING,
      description:
        "이번 턴 대사 직후 캐릭터의 진짜 속마음 한 줄(12~28자, 반말 독백체). 겉말과 대비되는 설렘·당황·장난기·반전이 드러나면 좋음.",
    },
    suggestedReplies: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "유저가 이 대사에 바로 받아치기 좋은 짧은 답장 후보 2개(각 15~42자). 첫 번째는 장난/티키타카형, 두 번째는 설렘/직진형. 종료 턴이면 빈 배열 가능.",
    },
    affinityDelta: {
      type: Type.INTEGER,
      description:
        "호감도 변화량. 일반 대화/농담은 -15~+15(유쾌한 농담 +3~+8), 경미한 무례함 1회차는 -20 이하, 심각한 위반 또는 2회 연속 무례함은 -50.",
    },
    boundaryLevel: {
      type: Type.STRING,
      enum: ["none", "warning", "forced_exit"],
      description:
        "none(일반/유쾌한 농담), warning(경미한 무례함 1회차 선 긋기), forced_exit(심각한 위반 또는 2회 연속 무례함으로 자리 마무리).",
    },
    isForcedExit: {
      type: Type.BOOLEAN,
      description:
        "심각한 위반(욕설·성희롱·심한 모욕) 또는 경고 후 2회 연속 무례함일 때만 true. 그 외는 반드시 false.",
    },
    isEarlyMatch: {
      type: Type.BOOLEAN,
      description:
        "4~5턴 구간에서 누적 호감도가 기준점보다 +25점 이상 돌파하고 결정적 설렘을 준 경우에만 true(캐릭터가 먼저 애프터 신청하는 히든 엔딩). 1~3턴 및 6턴에서는 반드시 false.",
    },
    extractedMemory: {
      type: Type.STRING,
      description:
        "다음 화에서 기억하고 써먹을 상대의 취향·습관·가치관 단서 한 문장. 캐릭터가 그날 밤 떠올리는 웹소설 지문처럼 과거형으로(예: \"말차라떼는 덜 달게 마신다고 했다.\"). '유저', '~함/~보임' 보고서체, '/' 기호 금지. 특별한 단서가 없으면 빈 문자열.",
    },
    innerThought: {
      type: Type.STRING,
      description:
        "6턴 종료 또는 isEarlyMatch 시 25자 이내 속마음. isForcedExit 시 20자 이내 단호한 속마음. 일반 진행 중에는 빈 문자열 가능.",
    },
    rememberedPoint: {
      type: Type.STRING,
      description:
        "종료 시 이번 에피소드에서 가장 기억에 남은 포인트 한 줄.",
    },
    highlightReason: {
      type: Type.STRING,
      description:
        "종료 시 호감도가 오르거나 하락·종료된 핵심 이유 한 줄.",
    },
    retryHint: {
      type: Type.STRING,
      description:
        "매칭 실패 또는 조기 종료 시 다음 재도전에서 참고할 짧은 힌트 한 줄.",
    },
    afterHoursText: {
      type: Type.STRING,
      description:
        "isEarlyMatch 또는 isForcedExit가 true일 때만 작성하는 그날 밤 캐릭터 카톡 1~2문장(50~130자, 이모티콘 금지). 일반 진행 턴이면 빈 문자열.",
    },
    afterHoursTime: {
      type: Type.STRING,
      description:
        'isEarlyMatch 또는 isForcedExit가 true일 때의 도착 시간(예: "오후 11:24"). 일반 턴이면 빈 문자열.',
    },
    epilogueStory: {
      type: Type.STRING,
      description:
        "isEarlyMatch 또는 isForcedExit가 true일 때만 작성하는 3인칭 웹소설 여운 내레이션 2~3문장(80~200자). 일반 턴이면 빈 문자열.",
    },
  },
  required: [
    "reply",
    "turnThought",
    "suggestedReplies",
    "affinityDelta",
    "boundaryLevel",
    "isForcedExit",
    "isEarlyMatch",
    "extractedMemory",
    "innerThought",
    "rememberedPoint",
    "highlightReason",
    "retryHint",
    "afterHoursText",
    "afterHoursTime",
    "epilogueStory",
  ],
};

const ParsedGeminiTurnSchema = z.object({
  reply: z.string().min(1).max(1200),
  turnThought: z.string().max(120).optional().default(""),
  suggestedReplies: z.array(z.string().max(120)).max(3).optional().default([]),
  affinityDelta: z.number(),
  boundaryLevel: BoundaryLevelSchema.optional().default("none"),
  isForcedExit: z.boolean().optional().default(false),
  isEarlyMatch: z.boolean().optional().default(false),
  extractedMemory: z.string().max(300).optional().default(""),
  innerThought: z.string().max(120).optional().default(""),
  rememberedPoint: z.string().max(200).optional().default(""),
  highlightReason: z.string().max(200).optional().default(""),
  retryHint: z.string().max(220).optional().default(""),
  afterHoursText: z.string().max(260).optional().default(""),
  afterHoursTime: z.string().max(32).optional().default(""),
  epilogueStory: z.string().max(420).optional().default(""),
});

function extractInlineEpilogue(parsed: {
  afterHoursText?: string;
  afterHoursTime?: string;
  epilogueStory?: string;
}): EndingEpilogue | undefined {
  const afterHoursText = (parsed.afterHoursText || "").trim().slice(0, 240);
  const epilogueStory = (parsed.epilogueStory || "").trim().slice(0, 380);
  if (afterHoursText.length < 12 || epilogueStory.length < 20) {
    return undefined;
  }
  const afterHoursTime =
    (parsed.afterHoursTime || "").trim().slice(0, 24) || "오후 11:28";
  return {
    afterHoursText,
    afterHoursTime,
    epilogueStory,
  };
}

const geminiEpilogueSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    afterHoursText: {
      type: Type.STRING,
      description:
        "그날 밤 집 가는 길 또는 귀가 직후 캐릭터가 보낸 현실 카톡 메시지 1~2문장(50~130자). 이모티콘 금지, 구어체 존댓말, 기억 단서나 방금 대화 디테일 반영.",
    },
    afterHoursTime: {
      type: Type.STRING,
      description: '메시지 도착 시간 (예: "오후 11:38", "오전 12:14").',
    },
    epilogueStory: {
      type: Type.STRING,
      description:
        "엔딩 이후 여운이 남는 짧은 3인칭 웹소설 내레이션 2~3문장(80~200자).",
    },
  },
  required: ["afterHoursText", "afterHoursTime", "epilogueStory"],
};

async function generatePersonalizedEpilogue(params: {
  character: DatingCharacter;
  episode: EpisodeNumber;
  endingTier: EndingTier;
  endingTitle: string;
  endingSubtitle: string;
  affinity: number;
  memorySummary: string;
  userWantsNextDate: boolean;
  recentHistory: DatingHistoryItem[];
}): Promise<EndingEpilogue | undefined> {
  try {
    const ai = aiClient();
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const prompt = buildEndingEpiloguePrompt(params);
    const response = await generateContentWithRetry(
      ai,
      {
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: geminiEpilogueSchema,
          temperature: 0.92,
        },
      },
      { retriesPerModel: 1 },
    );
    const raw = response.text?.trim();
    if (!raw) return undefined;
    const parsed = EndingEpilogueSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return undefined;
    return {
      afterHoursText: parsed.data.afterHoursText.trim().slice(0, 240),
      afterHoursTime: parsed.data.afterHoursTime.trim().slice(0, 24),
      epilogueStory: parsed.data.epilogueStory.trim().slice(0, 380),
    };
  } catch (err) {
    console.warn("[/api/dating/chat] Epilogue AI fallback used:", err);
    return undefined;
  }
}

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(request, {
      bucket: "dating:chat",
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      return rateLimitExceededResponse(rate.retryAfterSeconds);
    }

    const rawBody = await readRequest(request, 256 * 1024);
    const {
      message,
      userWantsNextDate,
      unlockedHiddenEnding,
      action,
      demoMode,
      pendingCard,
      session,
    } = DatingChatRequestSchema.parse(rawBody);

    // 체험 모드(AI 없이 정해진 답장)여도 2화부터는 패스가 필요하다
    if (session.episode > 1) {
      const access = await verifyPaidFeatureAccess(request, "ep2_plus");
      if (!access.allowed) return access.response;
    }

    const character = getCharacterById(session.characterId);
    if (!character) {
      return NextResponse.json(
        { error: "존재하지 않는 소개팅 캐릭터입니다." },
        { status: 404 },
      );
    }

    const scenario = getEpisodeScenario(character, session.episode);
    const trimmedMessage = message.trim();
    const prevWarnings = session.warningCount ?? 0;
    const wasRevealed = Boolean(
      session.isCharacterRevealed || session.episode > 1,
    );

    if (session.isForcedExit || session.endingType === "FORCED_EXIT") {
      return NextResponse.json(
        {
          error:
            "상대가 이미 자리를 떠나 이번 소개팅이 조기 종료되었습니다. 다시 도전하거나 다른 인연을 탐색해 주세요.",
          code: "FORCED_EXIT_ENDED",
        },
        { status: 400 },
      );
    }

    if (session.endingType === "EARLY_MATCH") {
      return NextResponse.json(
        {
          error: "이미 히든 엔딩(선제 애프터)으로 매칭이 성사되었습니다.",
          code: "ALREADY_EARLY_MATCHED",
        },
        { status: 400 },
      );
    }

    // Handle explicit final choice after turn 6
    const isFinalChoiceRequest =
      action === "final_choice" ||
      (session.turn >= MAX_TURNS_PER_EPISODE && trimmedMessage.length === 0);

    if (isFinalChoiceRequest) {
      if (session.turn < MAX_TURNS_PER_EPISODE) {
        return NextResponse.json(
          { error: "6턴 대화를 모두 마친 뒤에 최종 선택을 할 수 있어요." },
          { status: 400 },
        );
      }

      const finalBranch = resolveEndingBranch({
        character,
        episode: session.episode,
        affinity: session.affinity,
        passScore: scenario.passScore,
        matched: Boolean(
          userWantsNextDate && session.affinity >= scenario.passScore,
        ),
        userWantsNextDate,
        endingType: "NORMAL_END",
        memorySummary: session.memorySummary,
        warningCount: prevWarnings,
        unlockedHiddenEnding,
      });

      const aiEpilogue = demoMode
        ? undefined
        : await generatePersonalizedEpilogue({
            character,
            episode: session.episode,
            endingTier: finalBranch.endingTier,
            endingTitle: finalBranch.endingTitle,
            endingSubtitle: finalBranch.endingSubtitle,
            affinity: Math.round(session.affinity),
            memorySummary: session.memorySummary,
            userWantsNextDate,
            recentHistory: session.history,
          });

      const evaluation = evaluateFinalChoice({
        character,
        episode: session.episode,
        affinity: session.affinity,
        userWantsNextDate,
        memorySummary: session.memorySummary,
        endingType: "NORMAL_END",
        wasAlreadyRevealed: wasRevealed,
        warningCount: prevWarnings,
        unlockedHiddenEnding,
        epilogueOverride: aiEpilogue,
        draft: pendingCard
          ? {
              innerThought: pendingCard.innerThought,
              rememberedPoint: pendingCard.rememberedPoint,
              highlightReason: pendingCard.highlightReason,
              retryHint: pendingCard.retryHint,
            }
          : undefined,
      });

      const payload: DatingChatResponse = {
        reply: "",
        turn: MAX_TURNS_PER_EPISODE,
        maxTurns: MAX_TURNS_PER_EPISODE,
        affinity: Math.round(session.affinity),
        affinityDelta: 0,
        moodSignal: computeMoodSignal(session.affinity, scenario.passScore, 0),
        isEpisodeEnd: true,
        endingType: "NORMAL_END",
        isForcedExit: false,
        boundaryLevel: "none",
        warningCount: prevWarnings,
        isMatched: evaluation.isMatched,
        isCharacterRevealed: evaluation.isCharacterRevealed,
        nextEpisode: evaluation.nextEpisode,
        updatedMemorySummary: session.memorySummary,
        resultCard: evaluation.resultCard,
      };
      return NextResponse.json(signMatchResult(payload));
    }

    // FR-01: Server-side turn limit enforcement
    if (session.turn >= MAX_TURNS_PER_EPISODE) {
      return NextResponse.json(
        {
          error:
            "이번 에피소드의 6턴 대화가 모두 종료되었습니다. 최종 선택을 진행해 주세요.",
          code: "TURN_LIMIT_REACHED",
        },
        { status: 400 },
      );
    }

    if (!trimmedMessage) {
      return NextResponse.json(
        { error: "보낼 메시지를 입력해 주세요." },
        { status: 400 },
      );
    }

    // Demo mode (0-cost local engine)
    if (demoMode) {
      const demoOut = buildDemoDatingTurn({
        character,
        session,
        message: trimmedMessage,
        userWantsNextDate,
      });
      return NextResponse.json(signMatchResult(demoOut));
    }

    const nextTurn = session.turn + 1;
    const ai = aiClient();
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const systemInstruction = buildDatingSystemPrompt({
      character,
      episode: session.episode,
      nextTurn,
      currentAffinity: session.affinity,
      memorySummary: session.memorySummary,
      warningCount: prevWarnings,
      isCharacterRevealed: wasRevealed,
    });

    const contents = [
      ...session.history.slice(-16).map((item) => ({
        role: item.role === "model" ? ("model" as const) : ("user" as const),
        parts: [{ text: item.text }],
      })),
      {
        role: "user" as const,
        parts: [{ text: trimmedMessage }],
      },
    ];

    const response = await generateContentWithRetry(ai, {
      model,
      contents,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: geminiDatingTurnSchema,
        temperature: 0.95,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "AI 응답이 비어 있습니다. 잠시 후 다시 시도해 주세요." },
        { status: 502 },
      );
    }

    const parsed = ParsedGeminiTurnSchema.parse(JSON.parse(rawText));

    // Resolve server-authoritative boundary level & warning escalation
    let resolvedBoundary: BoundaryLevel = parsed.boundaryLevel;
    if (
      parsed.isForcedExit ||
      resolvedBoundary === "forced_exit" ||
      parsed.affinityDelta <= -45 ||
      ((resolvedBoundary === "warning" || parsed.affinityDelta <= -20) &&
        prevWarnings >= 1)
    ) {
      resolvedBoundary = "forced_exit";
    } else if (resolvedBoundary === "warning" || parsed.affinityDelta <= -20) {
      resolvedBoundary = "warning";
    } else {
      resolvedBoundary = "none";
    }

    const isForcedExit = resolvedBoundary === "forced_exit";
    const nextWarningCount =
      resolvedBoundary === "none" ? prevWarnings : prevWarnings + 1;

    // Server-safe affinity calculation
    const affinityDelta = clampAffinityDelta(
      parsed.affinityDelta,
      resolvedBoundary,
    );
    const affinity = applyAffinity(
      session.affinity,
      affinityDelta,
      resolvedBoundary,
    );
    const moodSignal =
      resolvedBoundary !== "none"
        ? "cool"
        : computeMoodSignal(affinity, scenario.passScore, affinityDelta);

    const cleanTurnThought = parsed.turnThought
      .replace(/["'“”‘’\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
    const cleanSuggestedReplies = (parsed.suggestedReplies || [])
      .map((s) => s.replace(/^["'“”]|["'“”]$/g, "").trim())
      .filter((s) => s.length >= 4 && s.length <= 100)
      .slice(0, 2);

    // Branch 1: FORCED_EXIT — Immediate termination without visual reveal (single-call epilogue, no 2nd serial LLM stall)
    if (isForcedExit) {
      const inlineForcedEpilogue = extractInlineEpilogue(parsed);

      const forcedCard = buildForcedExitResultCard({
        character,
        episode: session.episode,
        affinity,
        memorySummary: session.memorySummary,
        wasAlreadyRevealed: wasRevealed,
        epilogueOverride: inlineForcedEpilogue,
        draft: {
          innerThought: parsed.innerThought,
          rememberedPoint: parsed.rememberedPoint,
          highlightReason: parsed.highlightReason,
          retryHint: parsed.retryHint,
        },
      });

      const payload: DatingChatResponse = {
        reply: parsed.reply.trim(),
        turn: nextTurn,
        maxTurns: MAX_TURNS_PER_EPISODE,
        affinity,
        affinityDelta,
        moodSignal: "cool",
        isEpisodeEnd: true,
        endingType: "FORCED_EXIT",
        isForcedExit: true,
        boundaryLevel: "forced_exit",
        warningCount: nextWarningCount,
        isMatched: false,
        isCharacterRevealed: wasRevealed,
        nextEpisode: null,
        updatedMemorySummary: session.memorySummary,
        turnThought: cleanTurnThought || undefined,
        resultCard: forcedCard,
      };
      return NextResponse.json(signMatchResult(payload));
    }

    // Memory extraction & compact summary merge
    const updatedMemorySummary =
      resolvedBoundary === "warning"
        ? session.memorySummary
        : compressMemorySummary(
            session.memorySummary,
            parsed.extractedMemory,
            session.episode,
          );

    // Branch 2: EARLY_MATCH (Hidden Ending on Turns 4~5 when affinity >= passScore + 25)
    const triggerEarlyMatch =
      resolvedBoundary === "none" &&
      parsed.isEarlyMatch &&
      isEligibleForEarlyMatch(nextTurn, affinity, scenario.passScore);

    if (triggerEarlyMatch) {
      const inlineEarlyEpilogue = extractInlineEpilogue(parsed);

      const evalOut = evaluateFinalChoice({
        character,
        episode: session.episode,
        affinity,
        userWantsNextDate: true,
        memorySummary: updatedMemorySummary,
        endingType: "EARLY_MATCH",
        wasAlreadyRevealed: wasRevealed,
        warningCount: nextWarningCount,
        unlockedHiddenEnding: true,
        epilogueOverride: inlineEarlyEpilogue,
        draft: {
          innerThought: parsed.innerThought,
          rememberedPoint: parsed.rememberedPoint,
          highlightReason: parsed.highlightReason,
        },
      });

      const payload: DatingChatResponse = {
        reply: parsed.reply.trim(),
        turn: nextTurn,
        maxTurns: MAX_TURNS_PER_EPISODE,
        affinity,
        affinityDelta,
        moodSignal: "deep",
        isEpisodeEnd: true,
        endingType: "EARLY_MATCH",
        isForcedExit: false,
        boundaryLevel: "none",
        warningCount: nextWarningCount,
        isMatched: true,
        isCharacterRevealed: true,
        nextEpisode: evalOut.nextEpisode,
        updatedMemorySummary,
        extractedMemory: parsed.extractedMemory.trim() || undefined,
        turnThought: cleanTurnThought || undefined,
        resultCard: evalOut.resultCard,
      };
      return NextResponse.json(signMatchResult(payload));
    }

    // Branch 3: NORMAL_END (Turn 6 reached)
    const isEpisodeEnd = nextTurn >= MAX_TURNS_PER_EPISODE;

    if (isEpisodeEnd) {
      const evaluation = evaluateFinalChoice({
        character,
        episode: session.episode,
        affinity,
        userWantsNextDate,
        memorySummary: updatedMemorySummary,
        endingType: "NORMAL_END",
        wasAlreadyRevealed: wasRevealed,
        warningCount: nextWarningCount,
        unlockedHiddenEnding,
        draft: {
          innerThought: parsed.innerThought,
          rememberedPoint: parsed.rememberedPoint,
          highlightReason: parsed.highlightReason,
          retryHint: parsed.retryHint,
        },
      });

      const payload: DatingChatResponse = {
        reply: parsed.reply.trim(),
        turn: nextTurn,
        maxTurns: MAX_TURNS_PER_EPISODE,
        affinity,
        affinityDelta,
        moodSignal,
        isEpisodeEnd: true,
        endingType: "NORMAL_END",
        isForcedExit: false,
        boundaryLevel: resolvedBoundary,
        warningCount: nextWarningCount,
        isMatched: userWantsNextDate ? evaluation.isMatched : null,
        isCharacterRevealed: userWantsNextDate
          ? evaluation.isCharacterRevealed
          : wasRevealed,
        nextEpisode: userWantsNextDate ? evaluation.nextEpisode : null,
        updatedMemorySummary,
        extractedMemory: parsed.extractedMemory.trim() || undefined,
        turnThought: cleanTurnThought || undefined,
        resultCard: evaluation.resultCard,
      };
      return NextResponse.json(signMatchResult(payload));
    }

    const payload: DatingChatResponse = {
      reply: parsed.reply.trim(),
      turn: nextTurn,
      maxTurns: MAX_TURNS_PER_EPISODE,
      affinity,
      affinityDelta,
      moodSignal,
      isEpisodeEnd: false,
      endingType: null,
      isForcedExit: false,
      boundaryLevel: resolvedBoundary,
      warningCount: nextWarningCount,
      isMatched: null,
      isCharacterRevealed: wasRevealed,
      nextEpisode: null,
      updatedMemorySummary,
      extractedMemory: parsed.extractedMemory.trim() || undefined,
      turnThought: cleanTurnThought || undefined,
      suggestedReplies:
        cleanSuggestedReplies.length > 0 ? cleanSuggestedReplies : undefined,
      resultCard: null,
    };

    return NextResponse.json(signMatchResult(payload));
  } catch (error) {
    console.error("[/api/dating/chat] Error:", error);
    return apiError(error);
  }
}
