import { NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { z } from "zod";
import { PersonaSchema } from "@/lib/persona";
import { EpisodeScenarioSchema } from "@/lib/scenarios";
import {
  buildNovelizationPrompt,
  GeneratedNovelSchema,
  ILLUSTRATION_ASPECTS,
} from "@/lib/novel";
import {
  aiClient,
  apiError,
  legacyStudioDisabledResponse,
  readRequest,
} from "@/lib/aiServer";
import {
  RelationNotesSchema,
  RomanceAppointmentSchema,
} from "@/lib/studio";

const NovelRequestSchema = z.object({
  romanceEnding: z
    .object({
      decision: z.enum(["meet", "part", "pause"]),
      episode: z.number().int().min(1),
      atmosphere: z.enum(["warm", "tense"]).optional(),
      appointment: RomanceAppointmentSchema.optional(),
      relationNotes: RelationNotesSchema.optional(),
    })
    .optional(),
  persona: PersonaSchema,
  activeScenario: EpisodeScenarioSchema.nullable().optional(),
  messages: z
    .array(
      z.object({
        id: z.string().optional(),
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1),
      })
    )
    .min(1),
  options: z.object({
    perspective: z.enum(["first", "third"]).default("first"),
    style: z
      .enum(["modern-calm", "lyrical-romance", "dramatic"])
      .default("modern-calm"),
    length: z.enum(["short", "episode"]).default("episode"),
  }),
});

const geminiNovelSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    seriesTitle: { type: Type.STRING },
    episodeNumber: { type: Type.STRING },
    episodeTitle: { type: Type.STRING },
    logline: { type: Type.STRING },
    tags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sourceMessageIds: {type:Type.ARRAY,items:{type:Type.STRING}},
          subheading: { type: Type.STRING },
          paragraphs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          mood: { type: Type.STRING },
          recommendIllustration: { type: Type.BOOLEAN },
          illustrationCaption: { type: Type.STRING },
          illustrationPrompt: { type: Type.STRING },
          recommendedAspect: {
            type: Type.STRING,
            enum: [...ILLUSTRATION_ASPECTS],
          },
        },
        required: [
          "sourceMessageIds",
          "subheading",
          "paragraphs",
          "mood",
          "recommendIllustration",
          "illustrationCaption",
          "illustrationPrompt",
          "recommendedAspect",
        ],
      },
    },
    epilogueTeaser: { type: Type.STRING },
  },
  required: [
    "seriesTitle",
    "episodeNumber",
    "episodeTitle",
    "logline",
    "tags",
    "scenes",
    "epilogueTeaser",
  ],
};

export async function POST(request: Request) {
  const disabled = legacyStudioDisabledResponse();
  if (disabled) return disabled;
  try {
    const body = await readRequest(request, 4 * 1024 * 1024);
    const { persona, activeScenario, messages, options, romanceEnding } =
      NovelRequestSchema.parse(body);

    const ai = aiClient();
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const response = await ai.models.generateContent({
      model,
      contents:
        buildNovelizationPrompt(persona, messages, options, activeScenario) +
        (romanceEnding
          ? `\n[다음도 너 소설 각색 원칙 — ${romanceEnding.episode}화]
- 반드시 남길 것: 관계를 시작한 사건(맞선 파기 계약 제안 등), 사용자가 한 중요한 선택과 그에 따른 상대의 반응, 인물에 대한 인식이 달라진 순간, 둘만의 맥락이 생긴 핵심 대사, 대화에서 확인된 계획과 아직 풀리지 않은 문제. 호감·화해·만남·결말이 없었다면 만들지 않는다.${romanceEnding.relationNotes?.contractStatus === "withdrawn" ? "\n- 사용자가 계약을 거절해 계약이 철회되었다. 계약이 성립한 것처럼 쓰지 않는다." : ""}${romanceEnding.atmosphere === "tense" ? "\n- 실제 대화 분위기가 엇갈림/다툼으로 흘렀다. 억지로 다정하고 달콤한 분위기로 미화하지 말고, 날 선 감정과 거리감·오해의 결을 그대로 살린다." : ""}${romanceEnding.appointment ? `\n- 합의된 약속 장소와 시간: ${romanceEnding.appointment.when}, ${romanceEnding.appointment.where} (임의로 바꾸지 말고, 이 장소의 조명·소리·공기·상황에 맞는 묘사를 마지막 장면에 자연스럽게 살린다.)` : ""}
- 반드시 피할 것: 대화에 없던 고백·접촉·연애 관계·장소 합의를 임의로 추가하기, 반복 질문·공감 문장의 단순 나열, 사용자가 말하지 않은 감정의 임의 확정, 대화 로그에 이름만 붙여 옮기기.
- ${romanceEnding.decision === "pause" ? "사용자가 여기까지 한 화로 저장했다. 작별이나 만남으로 바꾸지 말고 미해결 상태 그대로 마친다. 재회나 새 사건을 예고하지 않으며 epilogueTeaser는 빈 문자열로 한다." : romanceEnding.decision === "part" ? "작별을 선택했다. 이 화에서 여운 있게 완결한다. 사용자가 말하지 않은 작별 이유를 지어내지 말고, 재회·후속 약속·다음 화 예고를 절대 만들지 않으며 epilogueTeaser는 빈 문자열로 한다." : "만남을 선택했다. 원문의 약속과 만남 장면으로 자연스럽게 마무리하고 다음 화에 대한 담백한 기대만 남긴다."}
- episodeNumber는 "${romanceEnding.episode}"로 설정한다.`
          : ""),
      config: {
        responseMimeType: "application/json",
        responseSchema: geminiNovelSchema,
        temperature: 0.85,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "웹소설 생성 응답이 비어 있습니다." },
        { status: 502 },
      );
    }

    const novel = GeneratedNovelSchema.parse(JSON.parse(rawText));
    if (romanceEnding) { novel.episodeNumber = String(romanceEnding.episode); if (romanceEnding.decision === "part") novel.epilogueTeaser = ""; }
    for (const scene of novel.scenes) {
      scene.sourceMessageIds = scene.sourceMessageIds.filter((id) =>
        messages.some((m) => m.id === id),
      );
    }
    return NextResponse.json({ novel });
  } catch (error) {
    console.error("[/api/novel] Error:", error);
    return apiError(error);
  }
}
