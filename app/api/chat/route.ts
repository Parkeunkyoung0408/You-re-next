import { reconcileContract, transcriptStatements } from "@/lib/contractLifecycle";
import { Type, type Schema, type Content } from "@google/genai";
import { z } from "zod";
import { buildChatSystemPrompt, PersonaSchema } from "@/lib/persona";
import { EpisodeScenarioSchema } from "@/lib/scenarios";
import {
  aiClient,
  apiError,
  legacyStudioDisabledResponse,
  readRequest,
} from "@/lib/aiServer";

import { replyDirection, DialogueReplySchema, serializeDirectedReply, applyReplyAcceptance, replyRepairReasons, needsMusicRecommendation, conversationDirection, conversationRepairReasons, needsConversationLead } from "@/lib/dialogueDirector";
import { turnMemoryPrompt, applyTurnMemory } from "@/lib/turnMemory";
import { parseAssistantMessage } from "@/lib/persona";
import { romanceInstruction } from "@/lib/romance";
import {
  RelationNotesSchema,
  RomanceAppointmentSchema,
  RomancePhaseSchema,
  RomanceToneSchema,
} from "@/lib/studio";

const turnAnalysisFormat: Schema = {
  type: Type.OBJECT,
  properties: {
    updates: { type: Type.ARRAY, items: {
      type: Type.OBJECT,
      properties: {
        kind: {type: Type.STRING, enum: ["plan", "agree", "cancel", "boundary", "preference", "taste", "fact", "topic", "resolve", "release"]},
        quote: {type: Type.STRING},
        target: {type: Type.STRING, nullable: true},
      },
      required: ["kind", "quote"],
    }},
    meetingIntent: {type: Type.STRING, enum: ["none", "deferred", "requested"]},
    focus: {type: Type.STRING},
  },
  required: ["updates", "meetingIntent", "focus"],
};
const replyFormat: Schema = {
  type: Type.OBJECT,
  properties: {
    reply: {type: Type.STRING},
    acceptedPlans: {type: Type.ARRAY, maxItems: "8", items: {
      type: Type.OBJECT,
      properties: {target: {type: Type.STRING}, quote: {type: Type.STRING}},
      required: ["target", "quote"],
    }},
  },
  required: ["reply", "acceptedPlans"],
};

const ChatRequestSchema = z.object({
  romance: z
    .object({
      episode: z.number().int().min(1),
      revealed: z.boolean(),
      turn: z.number().int().min(0),
      memories: z.string().max(20000),
      tone: RomanceToneSchema.optional(),
      phase: RomancePhaseSchema.optional(),
      relationNotes: RelationNotesSchema.optional(),
      appointment: RomanceAppointmentSchema.optional(),
    })
    .optional(),
  persona: PersonaSchema,
  affection: z.number().min(0).max(100).default(30),
  activeScenario: EpisodeScenarioSchema.nullable().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1),
      })
    )
    .min(1),
});

function buildGeminiContents(
  messages: Array<{ role: "user" | "assistant"; content: string }>
): Content[] {
  const recent = messages.slice(-24);
  const contents: Content[] = [];

  for (const msg of recent) {
    const geminiRole = msg.role === "assistant" ? "model" : "user";

    // Gemini multi-turn history must start with a user turn
    if (contents.length === 0 && geminiRole === "model") {
      contents.push({
        role: "user",
        parts: [{ text: "(장면이 시작되었다.)" }],
      });
    }

    const prev = contents[contents.length - 1];
    if (prev && prev.role === geminiRole && prev.parts) {
      prev.parts.push({ text: msg.content });
    } else {
      contents.push({
        role: geminiRole,
        parts: [{ text: msg.content }],
      });
    }
  }

  return contents;
}

export async function POST(request: Request) {
  const disabled = legacyStudioDisabledResponse();
  if (disabled) return disabled;
  try {
    const body = await readRequest(request, 2 * 1024 * 1024);
    const { persona, affection, activeScenario, messages, romance } =
      ChatRequestSchema.parse(body);

    const ai = aiClient();
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    if (romance) {
      // Also repair already-started chapter 2 sessions using the archived user transcript.
      const relationNotes = reconcileContract(romance.relationNotes, [
        ...transcriptStatements(romance.memories), ...messages,
      ]);
      const decisionResponse = await ai.models.generateContent({
        model,
        contents: turnMemoryPrompt(messages, relationNotes, romance.memories),
        config: { responseMimeType: "application/json", responseSchema: turnAnalysisFormat, temperature: 0.1 },
      });
      const decision = applyTurnMemory(JSON.parse(decisionResponse.text || "{}"), messages, relationNotes);
      const latestUser = messages.filter(m => m.role === "user").at(-1)?.content || "";
      const musicNow = needsMusicRecommendation(latestUser);
      const lead = romance.revealed && !musicNow && needsConversationLead(messages);
      const format: Schema = musicNow ? {...replyFormat, properties: {...replyFormat.properties,
        recommendation: {type: Type.OBJECT, properties: {title: {type: Type.STRING}, reason: {type: Type.STRING}}, required: ["title", "reason"]},
      }, required: [...replyFormat.required!, "recommendation"]} : lead ? {...replyFormat,
        properties: {...replyFormat.properties, continuation: {type: Type.STRING}},
        required: [...replyFormat.required!, "continuation"],
      } : replyFormat;
      const instruction = romanceInstruction(romance.episode, romance.revealed, romance.turn, romance.memories, romance.tone, romance.appointment, romance.phase, decision.notes) + replyDirection(decision, !romance.revealed) + conversationDirection(messages, romance.revealed)
        + (musicNow ? '\n이번 요청은 지금 곡 추천하기다. recommendation 필드에 title(실제 곡명과 음악가), reason(하진이 그 곡을 추천하는 이유를 자연스러운 존댓말 한 문장)을 반드시 작성한다. 미래로 미루거나 재생을 했다고 주장하지 않는다. 추천 내용은 네가 새로 고른다.' : "");
      const leadInstruction = lead ? '\n이번에는 짧은 사용자 말에 하진이 대화를 이어갈 차례다. reply에는 직접 반응 1~2문장, continuation에는 하진 자신의 구체적인 새 이야기 1~2문장을 별도로 쓴다. continuation은 사용자에게 실제로 보낼 대사다. 추상적인 긴장·편하게 얘기하자는 말만 쓰지 말고, 구체적인 물건·일상 경험·자기만의 생각이 드러나 사용자가 반응할 소재를 준다. 같은 계약 설명을 반복하거나 새 만남·장소·시간을 제안하지 않는다. 사용자의 취향이나 행동을 추측하지 않는다. 직전 하진 대사와 겹치지 않는 작은 내용을 지금 직접 말한다. 소재와 방향은 현재 대화를 보고 자유롭게 고른다.' : '';
      const generateReply = (correction = "") => ai.models.generateContent({
        model,
        contents: buildGeminiContents(messages.map(m => ({ ...m, content: parseAssistantMessage(m.content).cleanText }))),
        config: {
          responseMimeType: "application/json",
          responseSchema: format,
          temperature: 0.75,
          systemInstruction: instruction + leadInstruction + correction,
        },
      });
      const parseReply = (text?: string) => {
        const result = DialogueReplySchema.parse(JSON.parse(text || "{}"));
        if (musicNow) {
          if (!result.recommendation) throw new Error("추천할 곡을 고르지 못했어요. 다시 보내 주세요.");
          result.reply = `제가 고른 곡은 ‘${result.recommendation.title}’입니다. ${result.recommendation.reason}`;
        } else if (lead) {
          if (!result.continuation) throw new Error("답장을 이어 쓰지 못했어요. 한 번 더 보내 주세요.");
          result.reply = `${result.reply}\n\n${result.continuation}`;
        }
        return result;
      };
      const groundedContext = [...transcriptStatements(romance.memories), ...messages].filter(m => m.role === "user").map(m => m.content).join("\n") + JSON.stringify(romance.appointment || {}) + (!romance.revealed ? "\n설정: 내일 맞선이 이미 잡혀 있다." : "");
      let reply = parseReply((await generateReply()).text);
      const validateReply = (text: string) => [...replyRepairReasons(text, latestUser, groundedContext), ...conversationRepairReasons(text, messages)];
      const reasons = validateReply(reply.reply);
      if (reasons.length) {
        reply = parseReply((await generateReply(`\n[전송 전 수정]\n${reasons.join("\n")}\n초안은 폐기하고 최신 사용자 발화에 직접 답하는 새 응답을 작성한다.`)).text);
        if (validateReply(reply.reply).length) throw new Error("대화 응답을 완성하지 못했어요. 한 번 더 보내 주세요.");
      }
      return new Response(serializeDirectedReply(reply, applyReplyAcceptance(reply, decision)), {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
      });
    }

    const stream = await ai.models.generateContentStream({
      model,
      contents: buildGeminiContents(messages),
      config: {
        systemInstruction: buildChatSystemPrompt(persona, affection, activeScenario),
        temperature: 0.9,
      },
    });

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (chunk.text) {
              controller.enqueue(encoder.encode(chunk.text));
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (error) {
    console.error("[/api/chat] Error:", error);
    return apiError(error);
  }
}
