import { NextResponse } from "next/server";
import { z } from "zod";
import { aiClient, generateContentWithRetry, readRequest } from "@/lib/aiServer";
import { verifyPaidFeatureAccess } from "@/lib/entitlements";
import { getCharacterById } from "@/lib/dating/characters";
import {
  buildPersonalizedOpeningFallback,
  buildPersonalizedOpeningPrompt,
} from "@/lib/dating/engine";
import { EpisodeNumberSchema } from "@/lib/dating/types";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";

const OpeningRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  episode: EpisodeNumberSchema,
  memorySummary: z.string().max(1500).optional().default(""),
  wasOnHold: z.boolean().optional().default(false),
  switchedFromName: z.string().max(40).optional(),
  demoMode: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(request, {
      bucket: "dating:opening",
      maxRequests: 24,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      return rateLimitExceededResponse(rate.retryAfterSeconds);
    }

    const rawBody = await readRequest(request, 64 * 1024);
    const {
      characterId,
      episode,
      memorySummary,
      wasOnHold,
      switchedFromName,
      demoMode,
    } = OpeningRequestSchema.parse(rawBody);

    // 체험 모드여도 2화부터는 패스가 필요하다
    if (episode > 1) {
      const access = await verifyPaidFeatureAccess(request, "ep2_plus");
      if (!access.allowed) return access.response;
    }

    const character = getCharacterById(characterId);
    if (!character) {
      return NextResponse.json(
        { error: "존재하지 않는 캐릭터입니다." },
        { status: 404 },
      );
    }

    const fallback = buildPersonalizedOpeningFallback(
      character,
      episode,
      memorySummary,
      wasOnHold,
      switchedFromName,
    );

    // Episode 1, empty memory (without hold/switch), or demo mode uses instant deterministic opening
    if (
      episode === 1 ||
      (!memorySummary.trim() && !wasOnHold && !switchedFromName) ||
      demoMode
    ) {
      return NextResponse.json({ opening: fallback, personalized: episode > 1 });
    }

    try {
      const ai = aiClient();
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const response = await generateContentWithRetry(ai, {
        model,
        contents: buildPersonalizedOpeningPrompt({
          character,
          episode,
          memorySummary,
          wasOnHold,
          switchedFromName,
        }),
        config: {
          temperature: 0.92,
        },
      });
      const text = response.text?.trim().replace(/^["']|["']$/g, "");
      if (text && text.length >= 20) {
        return NextResponse.json({ opening: text, personalized: true });
      }
    } catch (aiErr) {
      console.warn("[/api/dating/opening] AI fallback used:", aiErr);
    }

    return NextResponse.json({ opening: fallback, personalized: true });
  } catch (error) {
    console.error("[/api/dating/opening] Error:", error);
    return NextResponse.json(
      { error: "오프닝 대사를 준비하지 못했습니다." },
      { status: 400 },
    );
  }
}
