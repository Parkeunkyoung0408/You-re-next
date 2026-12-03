import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { type Part } from "@google/genai";
import { z } from "zod";
import { aiClient, apiError, readRequest } from "@/lib/aiServer";
import {
  deductIllustrationCreditIfEnforced,
  verifyPaidFeatureAccess,
} from "@/lib/entitlements";
import { getCharacterById } from "@/lib/dating/characters";
import { buildDatingIllustrationPrompt } from "@/lib/dating/novelBook";
import { NOVEL_ILLUSTRATION_ENABLED } from "@/lib/seasonPass";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import { uploadNovelIllustrationToStorage } from "@/lib/supabaseServer";

const DatingIllustrateRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  scenePrompt: z.string().min(4).max(1200),
  aspectRatio: z.enum(["16:9", "4:3", "3:4", "1:1"]).default("16:9"),
});

function detectMimeFromExt(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

async function loadCharacterReferenceImage(
  portraitUrl: string,
): Promise<{ data: string; mimeType: string } | null> {
  if (!portraitUrl.startsWith("/")) return null;
  const publicRoot = path.resolve(process.cwd(), "public");
  const targetPath = path.resolve(publicRoot, portraitUrl.replace(/^\/+/, ""));
  if (!targetPath.startsWith(publicRoot + path.sep)) return null;
  try {
    const buf = await fs.readFile(targetPath);
    try {
      const sharp = (await import("sharp")).default;
      const resized = await sharp(buf)
        .rotate()
        .resize({
          width: 768,
          height: 768,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer();
      return {
        data: resized.toString("base64"),
        mimeType: "image/webp",
      };
    } catch {
      return {
        data: buf.toString("base64"),
        mimeType: detectMimeFromExt(targetPath),
      };
    }
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  // 기능이 꺼져 있으면 권한 확인·Gemini 호출 전에 바로 막는다
  if (!NOVEL_ILLUSTRATION_ENABLED) {
    return NextResponse.json(
      { error: "AI 장면 삽화는 준비 중이에요.", code: "FEATURE_DISABLED" },
      { status: 404 },
    );
  }
  try {
    const rate = checkRateLimit(request, {
      bucket: "dating:illustrate",
      maxRequests: 6,
      windowMs: 10 * 60_000,
    });
    if (!rate.allowed) {
      return rateLimitExceededResponse(
        rate.retryAfterSeconds,
        "삽화 생성 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
      );
    }

    const access = await verifyPaidFeatureAccess(request, "illustrate");
    if (!access.allowed) return access.response;

    const rawBody = await readRequest(request, 64 * 1024);
    const { characterId, scenePrompt, aspectRatio } =
      DatingIllustrateRequestSchema.parse(rawBody);

    const character = getCharacterById(characterId);
    if (!character) {
      return NextResponse.json(
        { error: "존재하지 않는 캐릭터입니다." },
        { status: 404 },
      );
    }

    const ai = aiClient();
    const imageModel =
      process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

    const refImage = await loadCharacterReferenceImage(character.portraitUrl);
    const parts: Part[] = [];
    if (refImage) {
      parts.push({
        inlineData: {
          mimeType: refImage.mimeType,
          data: refImage.data,
        },
      });
    }
    parts.push({
      text: buildDatingIllustrationPrompt(character, scenePrompt),
    });

    const response = await ai.models.generateContent({
      model: imageModel,
      contents: parts,
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: {
          aspectRatio,
        },
      },
    });

    const candidateParts = response.candidates?.[0]?.content?.parts ?? [];
    const imagePart = candidateParts.find((part) => part.inlineData?.data);

    if (!imagePart?.inlineData?.data) {
      return NextResponse.json(
        {
          error:
            "장면 삽화를 생성하지 못했어요. 잠시 후 다시 시도해 주세요.",
        },
        { status: 502 },
      );
    }

    const rawBuf = Buffer.from(imagePart.inlineData.data, "base64");
    let finalBuf: Buffer = rawBuf;
    let finalMime = imagePart.inlineData.mimeType || "image/png";
    let finalExt = finalMime === "image/webp" ? "webp" : "png";

    try {
      const sharp = (await import("sharp")).default;
      finalBuf = await sharp(rawBuf)
        .rotate()
        .resize({
          width: 1280,
          height: 1280,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82, effort: 4 })
        .toBuffer();
      finalMime = "image/webp";
      finalExt = "webp";
    } catch {
      // Keep original buffer if sharp compression fails
    }

    const remainingCredits = await deductIllustrationCreditIfEnforced(access);

    let imageUrl: string | null = null;
    if (access.mode === "supabase" && access.userId) {
      imageUrl = await uploadNovelIllustrationToStorage({
        userId: access.userId,
        characterId: character.id,
        buffer: finalBuf,
        contentType: finalMime,
        ext: finalExt,
      });
    }

    if (!imageUrl) {
      imageUrl = `data:${finalMime};base64,${finalBuf.toString("base64")}`;
    }

    return NextResponse.json({
      imageUrl,
      remainingCredits,
    });
  } catch (error) {
    console.error("[/api/dating/novel/illustrate] Error:", error);
    return apiError(error);
  }
}
