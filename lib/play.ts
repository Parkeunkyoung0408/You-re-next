import { parseAssistantMessage } from "./persona";
import { type SceneCard, type Studio } from "./studio";

/** Keep the actual exchange without a model call or invented event summary. */
export function bookmarkMoment(state: Studio, messageId: string): Studio {
  if (!state.persona) return state;
  const index = state.messages.findIndex((m) => m.id === messageId);
  const message = state.messages[index];
  if (!message || message.role !== "assistant" || message.status === "streaming" || message.status === "interrupted") return state;
  if (state.cards.some((c) => c.sessionId === state.sessionId && c.sourceMessageIds.at(-1) === messageId)) return state;
  const text = parseAssistantMessage(message.content).cleanText.trim();
  if (!text) return state;
  const previous = state.messages[index - 1];
  const source = previous?.role === "user" ? [previous, message] : [message];
  const now = new Date().toISOString();
  const card: SceneCard = {
    id: crypto.randomUUID(), sessionId: state.sessionId,
    personaVersion: state.personaVersion,
    personaSnapshot: structuredClone(state.persona), referenceImage: state.imageUrl,
    title: text.slice(0, 40), summary: text.slice(0, 300), eventType: "other",
    sourceMessageIds: source.map((m) => m.id), sourceMessagesSnapshot: structuredClone(source),
    origin: "manual", imageStatus: "idle", createdAt: now, updatedAt: now,
  };
  return { ...state, cards: [card, ...state.cards] };
}

// Drafts only: the user can adapt a situation to their world before sending it.
export const PLAY_PROMPTS = [
  { label: "뜻밖의 질문", text: "*잠깐 망설이다 너를 바라본다.* 나한테 궁금했는데 아직 못 물어본 게 있어?" },
  { label: "작은 비밀", text: "*목소리를 조금 낮춘다.* 오늘은 평소에 안 하던 이야기를 해볼까?" },
  { label: "함께할 일", text: "*너에게 한 걸음 다가간다.* 오늘은 같이 뭔가 해보고 싶은데, 넌 뭘 하고 싶어?" },
] as const;
