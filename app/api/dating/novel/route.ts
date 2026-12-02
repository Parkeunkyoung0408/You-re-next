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
import { getCharacterById } from "@/lib/dating/characters";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import {
  buildDatingNovelPrompt,
  buildDemoDatingNovelBook,
} from "@/lib/dating/novelBook";
import {
  DatingHistoryItemSchema,
  DatingNovelChapterSchema,
  EndingTierSchema,
  type DatingNovelBook,
} from "@/lib/dating/types";

const NovelRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  endingTier: EndingTierSchema.default("NORMAL"),
  endingTitle: z.string().min(1).max(100).default("다음은 너"),
  memorySummary: z.string().max(1500).optional().default(""),
  episodeLogs: z
    .object({
      "1": z.array(DatingHistoryItemSchema).max(20).optional(),
      "2": z.array(DatingHistoryItemSchema).max(20).optional(),
      "3": z.array(DatingHistoryItemSchema).max(20).optional(),
    })
    .optional()
    .default({}),
  hadSwitchTwist: z.boolean().optional().default(false),
  switchedFromName: z.string().max(40).nullable().optional(),
  demoMode: z.boolean().optional().default(false),
});

const geminiNovelSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    bookTitle: {
      type: Type.STRING,
      description: "감성적인 한국 로맨스 웹소설 단편 제목 (8~28자)",
    },
    subtitle: {
      type: Type.STRING,
      description: "부제 한 줄",
    },
    logline: {
      type: Type.STRING,
      description: "작품 소개 로그라인 1~2문장",
    },
    tags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "#해시태그 3~5개",
    },
    chapters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          chapterNumber: { type: Type.INTEGER },
          tag: { type: Type.STRING },
          title: { type: Type.STRING },
          pov: { type: Type.STRING, enum: ["third", "male_lead"] },
          paragraphs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          quoteHighlight: { type: Type.STRING },
          illustrationPrompt: { type: Type.STRING },
          illustrationCaption: { type: Type.STRING },
        },
        required: [
          "chapterNumber",
          "tag",
          "title",
          "pov",
          "paragraphs",
          "quoteHighlight",
          "illustrationPrompt",
          "illustrationCaption",
        ],
      },
      description: "정확히 4개의 챕터 (1~3장 본편 + 4장 남주 1인칭 외전)",
    },
    authorNote: {
      type: Type.STRING,
      description: "작품 마지막 여운 한 줄",
    },
  },
  required: [
    "bookTitle",
    "subtitle",
    "logline",
    "tags",
    "chapters",
    "authorNote",
  ],
};

const ParsedNovelSchema = z.object({
  bookTitle: z.string().min(1).max(100),
  subtitle: z.string().min(1).max(140),
  logline: z.string().min(1).max(260),
  tags: z.array(z.string().min(1).max(32)).min(1).max(6),
  chapters: z.array(DatingNovelChapterSchema).min(3).max(5),
  authorNote: z.string().min(1).max(240),
});

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(request, {
      bucket: "dating:novel",
      maxRequests: 8,
      windowMs: 10 * 60_000,
    });
    if (!rate.allowed) {
      return rateLimitExceededResponse(
        rate.retryAfterSeconds,
        "소설 생성 요청이 많습니다. 잠시 후 다시 시도해 주세요.",
      );
    }

    const rawBody = await readRequest(request, 256 * 1024);
    const parsedReq = NovelRequestSchema.parse(rawBody);

    // 체험 모드여도 웹소설은 패스가 필요하다
    const access = await verifyPaidFeatureAccess(request, "novel");
    if (!access.allowed) return access.response;

    const character = getCharacterById(parsedReq.characterId);
    if (!character) {
      return NextResponse.json(
        { error: "존재하지 않는 캐릭터입니다." },
        { status: 404 },
      );
    }

    const novelInput = {
      character,
      endingTier: parsedReq.endingTier,
      endingTitle: parsedReq.endingTitle,
      memorySummary: parsedReq.memorySummary,
      episodeLogs: {
        1: parsedReq.episodeLogs["1"],
        2: parsedReq.episodeLogs["2"],
        3: parsedReq.episodeLogs["3"],
      },
      hadSwitchTwist: parsedReq.hadSwitchTwist,
      switchedFromName: parsedReq.switchedFromName,
    };

    const fallbackBook = buildDemoDatingNovelBook(novelInput);

    if (parsedReq.demoMode) {
      return NextResponse.json({ book: fallbackBook, generatedByAi: false });
    }

    try {
      const ai = aiClient();
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const prompt = buildDatingNovelPrompt(novelInput);

      const response = await generateContentWithRetry(ai, {
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: geminiNovelSchema,
          temperature: 0.92,
        },
      });

      const rawText = response.text?.trim();
      if (rawText) {
        const parsedOut = ParsedNovelSchema.parse(JSON.parse(rawText));
        const book: DatingNovelBook = {
          id: `novel-${character.id}-${Date.now()}`,
          characterId: character.id,
          characterName: character.name,
          bookTitle: parsedOut.bookTitle.trim(),
          subtitle: parsedOut.subtitle.trim(),
          logline: parsedOut.logline.trim(),
          endingTier: parsedReq.endingTier,
          endingTitle: parsedReq.endingTitle,
          hadSwitchTwist: parsedReq.hadSwitchTwist,
          tags: parsedOut.tags.slice(0, 6),
          chapters: parsedOut.chapters.map((ch, idx) => ({
            ...ch,
            chapterNumber: idx + 1,
            illustrationUrl: null,
          })),
          authorNote: parsedOut.authorNote.trim(),
          createdAt: new Date().toISOString(),
        };
        return NextResponse.json({ book, generatedByAi: true });
      }
    } catch (aiErr) {
      console.warn("[/api/dating/novel] AI fallback used:", aiErr);
    }

    return NextResponse.json({ book: fallbackBook, generatedByAi: false });
  } catch (error) {
    console.error("[/api/dating/novel] Error:", error);
    return apiError(error);
  }
}
