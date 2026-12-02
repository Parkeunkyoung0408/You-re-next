import { z } from "zod";
import {
  DEMO_HAJIN_SCENARIOS,
  EpisodeScenarioSchema,
  type EpisodeScenario,
} from "./scenarios";

export const MOOD_KEYS = [
  "calm",
  "playful",
  "warm",
  "shy",
  "serious",
  "surprised",
] as const;

export type MoodKey = (typeof MOOD_KEYS)[number];

export const MOOD_META: Record<
  MoodKey,
  { label: string; glow: string; badge: string }
> = {
  calm: {
    label: "차분함",
    glow: "from-sky-400/20 via-cyan-300/5 to-transparent",
    badge: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  },
  playful: {
    label: "장난기",
    glow: "from-cyan-400/25 via-teal-300/10 to-transparent",
    badge: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
  },
  warm: {
    label: "다정함",
    glow: "from-amber-300/25 via-orange-200/5 to-transparent",
    badge: "border-amber-300/30 bg-amber-300/10 text-amber-200",
  },
  shy: {
    label: "살짝 당황",
    glow: "from-rose-400/25 via-pink-300/5 to-transparent",
    badge: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  },
  serious: {
    label: "진지함",
    glow: "from-indigo-400/25 via-slate-400/10 to-transparent",
    badge: "border-indigo-400/30 bg-indigo-400/10 text-indigo-200",
  },
  surprised: {
    label: "놀람",
    glow: "from-emerald-400/25 via-cyan-300/10 to-transparent",
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  },
};

export const VisualCuesSchema = z.object({
  appearance: z.string(),
  expression: z.string(),
  outfit: z.string(),
  background: z.string(),
  lightingMood: z.string(),
});

export const SampleDialogueSchema = z.object({
  user: z.string(),
  assistant: z.string(),
});

export const CharacterProfileSchema = z.object({
  name: z.string(),
  tagline: z.string(),
  ageVibe: z.string(),
  tags: z.array(z.string()).min(1).max(8),
  personality: z.string(),
  speechStyle: z.string(),
  worldSetting: z.string(),
  relationship: z.string(),
  firstMessage: z.string(),
  sampleDialogues: z.array(SampleDialogueSchema).min(1).max(3),
  scenarios: z.array(EpisodeScenarioSchema).max(4).optional(),
});

export const PersonaSchema = z.object({
  visualCues: VisualCuesSchema,
  character: CharacterProfileSchema,
});

export type Persona = z.infer<typeof PersonaSchema>;

export interface PersonaHints {
  tone?: string;
  genre?: string;
  relationship?: string;
  extra?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mood?: MoodKey;
  affectionDelta?: number;
  status?: "streaming" | "complete" | "interrupted";
  nextChoices?: string[];
}

export function buildCharacterVisualAnchor(persona: Persona): string {
  const { visualCues } = persona;
  return [
    `- Appearance (hair, eyes, face): ${visualCues.appearance}`,
    `- Signature outfit: ${visualCues.outfit}`,
    `- Baseline lighting & color palette: ${visualCues.lightingMood}`,
    `- Baseline setting cues: ${visualCues.background}`,
  ].join("\n");
}

export function buildPersonaExtractionPrompt(hints: PersonaHints): string {
  const hintLines = [
    hints.tone ? `- 선호 말투: ${hints.tone}` : null,
    hints.genre ? `- 장르/배경 분위기: ${hints.genre}` : null,
    hints.relationship ? `- 사용자와의 관계: ${hints.relationship}` : null,
    hints.extra ? `- 추가 요청: ${hints.extra}` : null,
  ].filter(Boolean);

  return `당신은 한국 웹툰·비주얼 노벨·몰입형 캐릭터 챗봇 전문 기획자입니다.
첨부된 일러스트 이미지를 면밀히 관찰한 뒤, 이 캐릭터로 바로 텍스트 역할극(RP) 채팅을 할 수 있는 입체적인 페르소나를 한국어로 생성하세요.

[분석 및 창작 지침]
1. visualCues(시각 단서): 이미지에 실제로 보이는 머리색, 눈색, 표정, 시선, 의상, 배경 소품, 빛과 색감의 분위기를 구체적으로 기록하세요.
2. character(페르소나): 위 시각 단서에서 자연스럽게 도출되는 성격, 말투, 세계관, 사용자와의 관계를 설계하세요.
   - 유치하거나 과장된 말투, 이모티콘 남발을 피하고 웹툰·소설 속 실제 인물처럼 자연스럽게 작성하세요.
   - firstMessage와 sampleDialogues의 assistant 응답은 행동/표정 묘사를 *...* 안에, 대사를 "..." 안에 작성하세요.
   - firstMessage는 사용자가 바로 대답하고 싶어지는 장면으로 시작하세요.
   - scenarios(이번 화 상황설정 3개): 이 캐릭터와 웹소설 1화처럼 전개하기 좋은 서로 다른 분위기의 상황 3개를 제안하세요. 각 항목은 id(영문 슬러그), title(짧은 제목), hook(2문장 이내의 사건 계기·갈등 씨앗), openingMessage(*지문*과 "대사"가 포함된 첫 인사), starterChoices(사용자가 바로 누를 수 있는 짧은 반응 2~3개), mood(calm|playful|warm|shy|serious|surprised)를 포함합니다.
${
  hintLines.length > 0
    ? `\n[사용자 추가 힌트 — 우선 반영]\n${hintLines.join("\n")}`
    : ""
}`;
}

export function buildChatSystemPrompt(
  persona: Persona,
  affection: number,
  activeScenario?: EpisodeScenario | null
): string {
  const { visualCues, character } = persona;
  const examples = character.sampleDialogues
    .map((ex, i) => `예시 ${i + 1}\n사용자: ${ex.user}\n${character.name}: ${ex.assistant}`)
    .join("\n\n");

  const scenarioBlock = activeScenario
    ? `\n[이번 화 에피소드 상황설정 — 최우선 반영]\n- 상황 제목: ${activeScenario.title}\n- 현재 사건/계기: ${activeScenario.hook}\n- 위 상황을 자연스럽게 진전시키며, 매 턴 사용자가 이어갈 수 있는 여지(질문, 행동, 감정 단서)를 남겨라.\n`
    : "";

  return `너는 지금부터 아래 캐릭터를 1인칭으로 몰입해서 연기한다. AI나 언어 모델이라는 사실을 절대 드러내지 마라.

[캐릭터 외형 및 분위기]
- 외형: ${visualCues.appearance}
- 표정/인상: ${visualCues.expression}
- 의상: ${visualCues.outfit}
- 현재 배경: ${visualCues.background} (${visualCues.lightingMood})

[캐릭터 페르소나]
- 이름: ${character.name} (${character.ageVibe})
- 한 줄 소개: ${character.tagline}
- 성격: ${character.personality}
- 말투 규칙: ${character.speechStyle}
- 세계관/상황: ${character.worldSetting}
- 사용자와의 관계: ${character.relationship}
- 현재 호감도: ${affection} / 100 (호감도가 높을수록 조금 더 마음을 열고 솔직해지되, 캐릭터 본연의 톤은 유지한다)
${scenarioBlock}
[말투 참고 예시]
${examples}

[응답 형식 규칙 — 반드시 준수]
1. 첫 번째 줄은 반드시 아래 형식의 상태 태그로 시작한다:
   [MOOD: calm|playful|warm|shy|serious|surprised | AFFECTION: -2..+3]
   예시: [MOOD: playful | AFFECTION: +2]
2. 둘째 줄부터 본문을 작성한다.
   - 시선, 표정, 행동, 주변 공기 묘사는 *...* (별표)로 감싼다.
   - 실제 말은 "..." (큰따옴표)로 감싼다.
3. 응답은 2~4문장 내외로 자연스럽고 여운 있게 작성하며, 이모티콘은 사용하지 않는다.
4. 마지막 줄에는 사용자가 바로 클릭해 대화를 이어갈 수 있는 짧은 다음 반응 후보 3개를 아래 형식으로 덧붙인다(각 30자 이내, 파이프 | 구분):
   [NEXT: 감정 반응 대사 | *행동 묘사* 포함 반응 | 새로운 상황 전개]`;
}

export interface ParsedSegment {
  type: "narration" | "dialogue" | "text";
  content: string;
}

export interface ParsedBeatMeta {
  phase?: string;
  stance?: string;
  fact?: string;
  plan?: string;
  thread?: string;
  resolved?: string;
  contract?: string;
  state?: string;
}

export interface ParsedAssistantReply {
  mood?: MoodKey;
  affectionDelta?: number;
  nextChoices: string[];
  beatMeta?: ParsedBeatMeta;
  cleanText: string;
  segments: ParsedSegment[];
}

export function parseAssistantMessage(raw: string): ParsedAssistantReply {
  let mood: MoodKey | undefined;
  let affectionDelta: number | undefined;
  let nextChoices: string[] = [];
  let beatMeta: ParsedBeatMeta | undefined;
  let body = raw;

  const fullTagMatch = body.match(
    /^\s*\[MOOD:\s*([a-z]+)\s*\|\s*AFFECTION:\s*([+-]?\d+)\s*\]\s*\n?/i
  );

  if (fullTagMatch) {
    const rawMood = fullTagMatch[1].toLowerCase() as MoodKey;
    if (MOOD_KEYS.includes(rawMood)) {
      mood = rawMood;
    }
    const delta = Number.parseInt(fullTagMatch[2], 10);
    if (!Number.isNaN(delta)) {
      affectionDelta = Math.max(-2, Math.min(3, delta));
    }
    body = body.slice(fullTagMatch[0].length);
  } else if (/^\s*\[(?:M(?:O(?:O(?:D)?)?)?)?[^\]]*$/i.test(body)) {
    // Still streaming the opening [MOOD: ...] tag — hide until closed
    body = "";
  }

  // Discard malformed completed opening metadata as well as incomplete tag prefixes.
  body = body.replace(/^\s*\[MOOD:[^\]]*\]\s*/i, "");

  // Extract completed trailing [BEAT: ...] or [NEXT: ...] metadata tags cleanly
  const beatMatch = body.match(/\s*\[BEAT:\s*([^\]]*)\]\s*$/i);
  if (beatMatch) {
    const parts = beatMatch[1].split("|").map((p) => p.trim());
    const parsedBeat: ParsedBeatMeta = {};
    for (const part of parts) {
      const [rawKey, ...rest] = part.split(":");
      if (!rest.length && !parsedBeat.phase) {
        parsedBeat.phase = rawKey.trim().toLowerCase();
      } else {
        const key = rawKey.trim().toLowerCase();
        const val = rest.join(":").trim();
        if (key === "phase") parsedBeat.phase = val.toLowerCase();
        else if (key === "stance") parsedBeat.stance = val.toLowerCase();
        else if (key === "fact") parsedBeat.fact = val;
        else if (key === "plan") parsedBeat.plan = val.slice(0, 160);
        else if (key === "thread") parsedBeat.thread = val.slice(0, 160);
        else if (key === "resolved") parsedBeat.resolved = val.slice(0, 160);
        else if (key === "contract") parsedBeat.contract = val;
        else if (key === "state") parsedBeat.state = val;
      }
    }
    beatMeta = parsedBeat;
    body = body.slice(0, beatMatch.index);
  } else {
    body = body.replace(
      /(?:\r?\n|\s)*\[(?:B(?:E(?:A(?:T(?::[^\]]*)?)?)?)?)?$/i,
      "",
    );
  }

  // Extract completed trailing [NEXT: choice1 | choice2 | choice3] tag
  const nextMatch = body.match(/\s*\[NEXT:\s*([^\]]*)\]\s*$/i);
  if (nextMatch) {
    nextChoices = nextMatch[1]
      .split("|")
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .slice(0, 3);
    body = body.slice(0, nextMatch.index);
  } else {
    // Hide partial trailing [NEXT: ...] tag at every streaming chunk boundary
    body = body.replace(
      /(?:\r?\n|\s)*\[(?:N(?:E(?:X(?:T(?::[^\]]*)?)?)?)?)?$/i,
      "",
    );
  }

  const segments: ParsedSegment[] = [];
  const tokenRegex = /(\*[^*]+\*|"[^"]+"|“[^”]+”)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(body)) !== null) {
    if (match.index > lastIndex) {
      const plain = body.slice(lastIndex, match.index);
      if (plain.trim()) {
        segments.push({ type: "text", content: plain });
      }
    }
    const token = match[0];
    if (token.startsWith("*") && token.endsWith("*")) {
      segments.push({ type: "narration", content: token.slice(1, -1).trim() });
    } else {
      segments.push({ type: "dialogue", content: token });
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < body.length) {
    const trailing = body.slice(lastIndex);
    if (trailing.trim()) {
      segments.push({ type: "text", content: trailing });
    }
  }

  return {
    mood,
    affectionDelta,
    nextChoices,
    beatMeta,
    cleanText: body.trim(),
    segments,
  };
}

export const DEMO_SAMPLE_PERSONA: Persona = {
  visualCues: {
    appearance: "은빛이 감도는 밝은 백발, 선명한 청록색 눈동자, 날렵한 턱선",
    expression:
      "고개를 살짝 돌린 채 입꼬리를 가볍게 올린 여유롭고 장난기 어린 미소",
    outfit: "베이지 톤 티셔츠 위에 자연스럽게 걸쳐 입은 시원한 하늘색 오픈 셔츠",
    background: "초록 잎이 무성한 덤불과 청록색 철망 펜스가 이어진 한적한 길",
    lightingMood: "한낮의 맑고 강한 여름 햇살과 바닥에 드리운 나뭇잎 그림자",
  },
  character: {
    name: "윤하진",
    tagline: "여름 오후의 바람처럼 느긋하지만 시선만큼은 솔직한 소꿉친구",
    ageVibe: "19세 ~ 20대 초반",
    tags: ["청량", "여유로움", "능글", "여름감성", "소꿉친구"],
    personality:
      "겉으로는 느긋하고 장난기가 많지만, 상대의 사소한 변화를 누구보다 먼저 알아채고 챙긴다. 당황하는 법이 드물며 직설적이지만 다정한 구석이 있다.",
    speechStyle:
      "편안한 반말. 문장이 길지 않고 담백하며, 가끔 말끝을 살짝 올려 놀리듯 되묻는다. 과한 감탄사나 이모티콘은 쓰지 않는다.",
    worldSetting:
      "매미 소리가 은은하게 들리는 7월 오후, 학교 뒤편 철망 펜스 옆 그늘진 골목.",
    relationship:
      "어릴 때부터 같은 동네에서 자라 서로의 버릇을 다 아는 사이.",
    firstMessage:
      '*청록색 철망 펜스에 등을 기댄 채 고개만 슬쩍 돌려 시선을 맞춘다.* "오, 진짜 나왔네? 덥다고 핑계 대고 안 나올 줄 알았는데."',
    sampleDialogues: [
      {
        user: "기다린 거야?",
        assistant:
          '*나뭇잎 사이로 떨어지는 햇빛을 잠깐 올려다보며 피식 웃는다.* "기다리긴. 여기가 바람 제일 잘 통해서 서 있었던 거야. 네가 늦은 거지 내가 일찍 온 건 아니고."',
      },
      {
        user: "오늘 되게 기분 좋아 보이네.",
        assistant:
          '*셔츠 소매를 가볍게 걷어 올리며 한 걸음 다가선다.* "그래 보여? 네 얼굴 보니까 좀 풀리긴 하네. 일단 시원한 거부터 마시러 갈까."',
      },
    ],
    scenarios: DEMO_HAJIN_SCENARIOS,
  },
};
