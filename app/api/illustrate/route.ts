import { NextResponse } from "next/server";
import { type Part } from "@google/genai";
import { z } from "zod";
import { PersonaSchema } from "@/lib/persona";
import {
  buildSceneIllustrationPrompt,
  ILLUSTRATION_ASPECTS,
} from "@/lib/novel";
import {
  aiClient,
  apiError,
  legacyStudioDisabledResponse,
  readRequest,
  validateReference,
} from "@/lib/aiServer";
import { ImageSchema } from "@/lib/studio";

const IllustrateRequestSchema = z.object({
  persona: PersonaSchema,
  purpose: z.enum(["card", "novel"]).default("novel"),
  prompt: z.string().min(4).max(50000),
  aspectRatio: z.enum(ILLUSTRATION_ASPECTS).default("16:9"),
  referenceImageBase64: z.string().optional(),
  referenceMimeType: z.string().optional(),
});

export async function POST(request: Request) {
  const disabled = legacyStudioDisabledResponse();
  if (disabled) return disabled;
  try {
    const body = await readRequest(request);
    const {
      persona,
      prompt,
      aspectRatio,
      referenceImageBase64,
      referenceMimeType,
    } = IllustrateRequestSchema.parse(body);

    if (referenceImageBase64 || referenceMimeType) {
      if (!referenceImageBase64 || !referenceMimeType) {
        throw new Error("잘못된 이미지 데이터입니다.");
      }
      await validateReference(referenceImageBase64, referenceMimeType);
    }

    const ai = aiClient();
    const imageModel =
      process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

    const parts: Part[] = [];
    if (referenceImageBase64 && referenceMimeType) {
      parts.push({
        inlineData: {
          mimeType: referenceMimeType,
          data: referenceImageBase64,
        },
      });
    }
    parts.push({
      text: buildSceneIllustrationPrompt(persona, prompt),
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
            "Gemini가 이미지를 반환하지 않았습니다. 프롬프트를 조금 수정하거나 GEMINI_IMAGE_MODEL 설정을 확인해 주세요.",
        },
        { status: 502 },
      );
    }

    const mimeType = imagePart.inlineData.mimeType || "image/png";
    const imageUrl = ImageSchema.parse(
      `data:${mimeType};base64,${imagePart.inlineData.data}`,
    );

    return NextResponse.json({ imageUrl });
  } catch (error) {
    console.error("[/api/illustrate] Error:", error);
    return apiError(error);
  }
}
