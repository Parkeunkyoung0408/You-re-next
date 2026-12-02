import { NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import {
  buildPersonaExtractionPrompt,
  PersonaSchema,
} from "@/lib/persona";
import {
  aiClient,
  apiError,
  legacyStudioDisabledResponse,
  validateImageBuffer,
  validateOrigin,
} from "@/lib/aiServer";

const MAX_REQUEST_SIZE = 12 * 1024 * 1024; // 12MB multipart request cap

const geminiPersonaSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    visualCues: {
      type: Type.OBJECT,
      properties: {
        appearance: { type: Type.STRING },
        expression: { type: Type.STRING },
        outfit: { type: Type.STRING },
        background: { type: Type.STRING },
        lightingMood: { type: Type.STRING },
      },
      required: [
        "appearance",
        "expression",
        "outfit",
        "background",
        "lightingMood",
      ],
    },
    character: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        tagline: { type: Type.STRING },
        ageVibe: { type: Type.STRING },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        personality: { type: Type.STRING },
        speechStyle: { type: Type.STRING },
        worldSetting: { type: Type.STRING },
        relationship: { type: Type.STRING },
        firstMessage: { type: Type.STRING },
        sampleDialogues: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              user: { type: Type.STRING },
              assistant: { type: Type.STRING },
            },
            required: ["user", "assistant"],
          },
        },
        scenarios: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              hook: { type: Type.STRING },
              openingMessage: { type: Type.STRING },
              starterChoices: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              mood: {
                type: Type.STRING,
                enum: [
                  "calm",
                  "playful",
                  "warm",
                  "shy",
                  "serious",
                  "surprised",
                ],
              },
            },
            required: [
              "id",
              "title",
              "hook",
              "openingMessage",
              "starterChoices",
            ],
          },
        },
      },
      required: [
        "name",
        "tagline",
        "ageVibe",
        "tags",
        "personality",
        "speechStyle",
        "worldSetting",
        "relationship",
        "firstMessage",
        "sampleDialogues",
        "scenarios",
      ],
    },
  },
  required: ["visualCues", "character"],
};

export async function POST(request: Request) {
  const disabled = legacyStudioDisabledResponse();
  if (disabled) return disabled;
  try {
    validateOrigin(request);
    if (Number(request.headers.get("content-length") || 0) > MAX_REQUEST_SIZE) {
      return NextResponse.json(
        { error: "요청이 너무 큽니다. 10MB 이하 이미지를 올려주세요." },
        { status: 413 },
      );
    }

    const ai = aiClient();

    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File)) {
      return NextResponse.json(
        { error: "이미지 파일이 필요합니다." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await image.arrayBuffer());
    await validateImageBuffer(buffer, image.type);

    const hints = {
      tone: String(formData.get("tone") || "").trim().slice(0, 120) || undefined,
      genre: String(formData.get("genre") || "").trim().slice(0, 120) || undefined,
      relationship:
        String(formData.get("relationship") || "").trim().slice(0, 160) || undefined,
      extra: String(formData.get("extra") || "").trim().slice(0, 240) || undefined,
    };

    const base64Image = buffer.toString("base64");
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          inlineData: {
            mimeType: image.type,
            data: base64Image,
          },
        },
        {
          text: buildPersonaExtractionPrompt(hints),
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: geminiPersonaSchema,
        temperature: 0.85,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "Gemini로부터 유효한 응답을 받지 못했습니다." },
        { status: 502 },
      );
    }

    const parsedJson = JSON.parse(rawText);
    const persona = PersonaSchema.parse(parsedJson);

    return NextResponse.json({ persona });
  } catch (error) {
    console.error("[/api/persona] Error:", error);
    return apiError(error);
  }
}
