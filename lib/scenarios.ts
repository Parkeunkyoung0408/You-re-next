import { z } from "zod";
import type { ChatMessage, MoodKey, Persona } from "./persona";

export const EpisodeScenarioSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(60),
  hook: z.string().min(1).max(260),
  openingMessage: z.string().min(1).max(600),
  starterChoices: z.array(z.string().min(1).max(80)).max(3).default([]),
  mood: z
    .enum(["calm", "playful", "warm", "shy", "serious", "surprised"])
    .optional(),
});

export type EpisodeScenario = z.infer<typeof EpisodeScenarioSchema>;

export const DEMO_HAJIN_SCENARIOS: EpisodeScenario[] = [
  {
    id: "hajin-rain-umbrella",
    title: "갑작스러운 소나기와 우산 하나",
    hook: "7월 오후 철망 펜스 앞에서 얘기하던 중 갑자기 여름 소나기가 쏟아져 버스 정류장 지붕 아래로 피했다. 우산은 하진의 가방 안에 딱 하나뿐이다.",
    openingMessage:
      '*후두둑 빗줄기가 쏟아지자 자연스럽게 내 손목을 잡아 정류장 지붕 아래로 끌어당긴다. 젖은 은발 끝에서 물방울이 툭 떨어진다.* "아, 진짜 여름 비는 예고도 없네. 잠깐만, 가방에 접이식 우산 하나 있긴 한데… 둘이 쓰면 좀 좁겠다."',
    starterChoices: [
      '"괜찮아, 나 어깨 좀 젖어도 돼."',
      '*젖은 앞머리를 보며* "너부터 닦아, 감기 걸리겠다."',
      '"비가 그칠 때까지 여기 조금만 더 있을까?"',
    ],
    mood: "playful",
  },
  {
    id: "hajin-unspoken-move",
    title: "말하지 못한 이사 소식",
    hook: "방학 직전 7월 오후, 다음 학기에 다른 지역으로 떠나게 됐지만 아직 하진에게 말하지 못했다. 그런데 평소처럼 펜스 앞에 서 있던 하진이 이미 눈치를 챈 듯하다.",
    openingMessage:
      '*차가운 캔 음료 두 개를 들고 철망 펜스에 기대어 서 있다가, 내가 다가오자 평소보다 조금 오래 시선을 맞춘다.* "왔네. 근데 너 요즘 왜 자꾸 내 눈 피하냐? 할 말 있으면 그냥 지금 해."',
    starterChoices: [
      '"하진아, 사실 나 다음 달에 이사 가게 됐어."',
      '"아니야, 그냥 더워서 그런 거지."',
      '*캔을 받아 들며* "너는… 내가 갑자기 없어지면 어떨 것 같아?"',
    ],
    mood: "serious",
  },
  {
    id: "hajin-time-capsule",
    title: "7년 전 묻어둔 타임캡슐",
    hook: "곧 재개발될 옛 놀이터 앞에서 하진이 7년 전 둘이 함께 묻어둔 낡은 깡통을 먼저 파냈다. 안에 내가 기억 못 하는 쪽지가 하나 들어 있는 눈치다.",
    openingMessage:
      '*흙이 묻은 작은 깡통을 손바닥 위에서 굴리며 능글맞게 웃는다.* "야, 이거 기억나? 네가 절대 열어보지 말라고 신신당부했던 거. 방금 꺼냈는데… 안에 네가 쓴 쪽지 하나 있더라."',
    starterChoices: [
      '"잠깐, 너 그거 벌써 읽었어?!"',
      '"내가 뭘 썼길래 그렇게 웃는 거야?"',
      '*깡통을 뺏으려 손을 뻗는다.* "이리 내놔, 나부터 볼래."',
    ],
    mood: "playful",
  },
];

interface DemoTurnScript {
  mood: MoodKey;
  affectionDelta: number;
  content: string;
  nextChoices: string[];
}

const DEMO_SCRIPTS: Record<string, DemoTurnScript[]> = {
  "hajin-rain-umbrella": [
    {
      mood: "warm",
      affectionDelta: 2,
      content:
        '*가방에서 남색 접이식 우산을 꺼내 펼치며 피식 웃는다. 우산대가 내 쪽으로 슬쩍 기울어진다.* "무슨 소리야, 네가 젖으면 내가 신경 쓰이잖아. 이쪽으로 조금만 더 붙어. 어깨 닿는다고 잡아먹진 않으니까."',
      nextChoices: [
        '*우산 아래로 한 걸음 붙어 선다.* "네 쪽 어깨가 다 젖잖아."',
        '"너 원래 이렇게 다정했던가?"',
        '*멀리서 버스가 다가오는 불빛을 가리킨다.* "어, 저기 버스 온다."',
      ],
    },
    {
      mood: "shy",
      affectionDelta: 3,
      content:
        '*예상보다 가까워진 거리에 잠시 시선이 흔들리더니, 괜히 빗속을 바라보며 목 뒤를 슬쩍 쓸어내린다.* "…뭘 새삼스럽게 그래. 네가 먼저 챙겨달라고 눈치 준 거잖아. 비 멈출 때까지만 딱 이대로 서 있자."',
      nextChoices: [
        '"그럼 비 그치면 시원한 거 먹으러 갈래?"',
        '*작게 웃으며* "하진아, 너 귀 끝 빨개졌어."',
        '"오늘 비 온 게 생각보다 나쁘지 않네."',
      ],
    },
    {
      mood: "warm",
      affectionDelta: 2,
      content:
        '*우산 위로 떨어지는 빗소리가 조금씩 잦아드는 사이, 아까보다 한결 부드러운 눈빛으로 고개를 숙여 시선을 맞춘다.* "그래, 약속했다? 다음엔 우산 하나 말고 아예 핑계 없이 나와. 그때도 내가 먼저 기다리고 있을게."',
      nextChoices: [
        '"응, 다음엔 안 늦고 먼저 나갈게."',
        '*손가락을 내밀며* "진짜 약속한 거다?"',
      ],
    },
  ],
  "hajin-unspoken-move": [
    {
      mood: "serious",
      affectionDelta: 1,
      content:
        '*손에 쥐고 있던 캔을 천천히 내려놓으며 한숨 대신 짧은 침묵을 삼킨다. 평소 같던 장난기가 싹 가신 얼굴이다.* "…역시 맞네. 저번에 네 방 불 켜진 채로 박스 쌓여 있는 거 봤어. 언제 말하려고 했어?"',
      nextChoices: [
        '"말하면 네가 어떤 표정 지을지 몰라서 망설였어."',
        '"미안해. 나도 아직 실감이 안 나서 그랬어."',
        '"멀어져도 우리 연락 계속하면 되잖아."',
      ],
    },
    {
      mood: "warm",
      affectionDelta: 3,
      content:
        '*잠깐 시선을 피했다가 다시 똑바로 마주 보며 입꼬리를 약하게 올린다.* "바보냐. 내가 화낼 줄 알았어? 그냥… 마지막까지 평소처럼 웃으면서 보낼 시간은 남겨줬어야지. 아직 방학 끝날 때까지 시간 있잖아."',
      nextChoices: [
        '"남은 시간 동안 가고 싶었던 데 다 가자."',
        '*고개를 끄덕이며* "네가 그렇게 말해줘서 좀 놓인다."',
        '"이사 가기 전에 꼭 들어야 할 말 있어?"',
      ],
    },
    {
      mood: "shy",
      affectionDelta: 3,
      content:
        '*살짝 망설이듯 셔츠 소매를 만지작거리다가 결국 솔직한 목소리로 말한다.* "있지. 가기 전에 주말 하루는 무조건 나한테 비워둬. 그때는 장난 안 치고, 그동안 못 했던 말 제대로 할 거니까."',
      nextChoices: [
        '"알았어, 이번 주말 하루 종일 비워둘게."',
        '"무슨 말인데? 조금만 미리 알려주면 안 돼?"',
      ],
    },
  ],
  "hajin-time-capsule": [
    {
      mood: "playful",
      affectionDelta: 2,
      content:
        '*깡통을 슬쩍 등 뒤로 숨기며 청록색 눈동자를 반짝인다.* "에이, 남의 비밀을 내가 함부로 다 읽겠냐? 딱 첫 줄만 봤어. \'윤하진한테는 절대 비밀\'이라고 써 있던데, 이거 나한테 숨길 게 뭐였냐?"',
      nextChoices: [
        '"진짜 첫 줄만 본 거 맞아? 빨리 줘!"',
        '*살짝 당황하며* "어릴 때 쓴 거라 기억도 안 난단 말이야."',
        '"그럼 네가 쓴 쪽지도 같이 열어보자."',
      ],
    },
    {
      mood: "shy",
      affectionDelta: 3,
      content:
        '*내 쪽지 이야기에 괜히 헛기침을 하더니, 깡통 안에서 접힌 종이 두 장을 꺼내 내민다.* "…내 건 지금 보면 좀 창피한데. 뭐, 어차피 그때나 지금이나 크게 달라진 건 없으니까 같이 보자."',
      nextChoices: [
        '*쪽지를 펼치며* "어? 너 여기 내 이름 엄청 크게 썼는데?"',
        '"설마 커서도 계속 옆에 있겠다고 쓴 거야?"',
        '*웃음을 참으며* "윤하진, 어릴 때도 지금이랑 똑같았네."',
      ],
    },
    {
      mood: "warm",
      affectionDelta: 2,
      content:
        '*쪽지를 바라보는 내 얼굴을 한참 보다가, 햇살 아래서 느긋하지만 진심 어린 미소를 짓는다.* "그때 약속, 아직 유효한 거 알지? 오늘은 새 쪽지 하나 써서 다시 묻어두자. 이번엔 7년 말고 내년 여름에 열어보게."',
      nextChoices: [
        '"좋아, 내년 여름에도 꼭 같이 오자."',
        '"이번 쪽지엔 비밀 없이 솔직하게 쓸게."',
      ],
    },
  ],
};

const DEFAULT_DEMO_SCRIPT: DemoTurnScript[] = [
  {
    mood: "playful",
    affectionDelta: 2,
    content:
      '*나뭇잎 사이로 떨어지는 햇빛을 올려다보며 피식 웃는다.* "기다리긴. 여기가 바람 제일 잘 통해서 서 있었던 거야. 근데 네 얼굴 보니까 좀 풀리긴 하네. 일단 시원한 거부터 마시러 갈까?"',
    nextChoices: [
      '"네가 사주는 거면 따라갈게."',
      '*손에 들린 음료를 보며* "이미 내 것까지 사 온 거 아니야?"',
      '"오늘따라 유독 기분 좋아 보이는데 무슨 일 있어?"',
    ],
  },
  {
    mood: "warm",
    affectionDelta: 2,
    content:
      '*차가운 캔 음료 하나를 내 손바닥에 톡 올려놓는다.* "들켰네. 네가 좋아하던 복숭아 맛 마지막 하나 남은 거 집어 왔지. 잠깐 벤치에 앉아서 쉬다 갈래?"',
    nextChoices: [
      '"고마워, 역시 네가 제일 잘 알아."',
      '*벤치에 나란히 앉으며* "요즘 바빴지? 얼굴 좀 피곤해 보여."',
      '"다음엔 내가 맛있는 거 사줄게, 약속해."',
    ],
  },
  {
    mood: "shy",
    affectionDelta: 3,
    content:
      '*캔 따개를 따다 말고 잠깐 시선을 비스듬히 돌린다.* "별거 아닌데 뭘 그렇게 진지하게 고마워해. …그래도 다음 약속은 잊지 마. 네가 먼저 꺼낸 거니까."',
    nextChoices: [
      '"당연히 안 잊지, 이번 주말 어때?"',
      '"하진아, 다음엔 바다 보러 가자."',
    ],
  },
];

export const DEMO_LOCAL_MAX_TURNS = 3;

export const STORY_TWIST_CHIPS: Array<{ label: string; text: string }> = [
  {
    label: "소나기 돌발",
    text: '*갑자기 하늘이 어두워지더니 굵은 빗방울이 쏟아지기 시작한다.* "어, 비 온다! 일단 저기 지붕 아래로 피하자."',
  },
  {
    label: "갑작스러운 전화",
    text: '*그때 주머니 속 휴대폰이 요란하게 울린다. 화면을 보자 표정이 살짝 굳는다.* "잠깐만, 이거… 꼭 받아야 할 것 같아."',
  },
  {
    label: "솔직한 고백",
    text: '*잠시 망설이다가 조심스럽게 시선을 맞춘다.* "사실 아까부터 계속 하고 싶었던 말이 있어."',
  },
];

/**
 * Always returns 3 playable episode scenarios — even for legacy personas already
 * saved in IndexedDB before `scenarios` was introduced.
 */
export function getEffectiveScenarios(persona: Persona): EpisodeScenario[] {
  if (persona.character.scenarios && persona.character.scenarios.length > 0) {
    return persona.character.scenarios;
  }
  if (persona.character.name === "윤하진") {
    return DEMO_HAJIN_SCENARIOS;
  }
  const name = persona.character.name;
  const setting = persona.character.worldSetting || "평소 자주 마주치던 장소";
  return [
    {
      id: "universal-rain-shelter",
      title: "갑작스러운 소나기와 우산 하나",
      hook: `${setting}에서 이야기를 나누던 중 예고 없는 소나기가 쏟아져 급히 비를 피하게 되었다. 우산은 단 하나뿐이다.`,
      openingMessage: `*후두둑 빗줄기가 쏟아지자 ${name}이(가) 자연스럽게 이쪽을 돌아보며 처마 아래로 손짓한다.* "갑자기 비가 쏟아지네. 일단 여기로 들어와. 우산 하나밖에 없는데, 비 그칠 때까지 좀 기다릴까?"`,
      starterChoices: [
        '"괜찮아, 우산 같이 쓰고 가도 돼."',
        '*젖은 어깨를 털며* "너부터 안 젖게 이쪽으로 와."',
        '"비가 그칠 때까지 여기서 얘기 좀 더 할까?"',
      ],
      mood: "warm",
    },
    {
      id: "universal-unspoken-secret",
      title: "말하지 못한 비밀",
      hook: `${name}에게 아직 털어놓지 못한 중요한 소식이 있다. 그런데 오늘따라 ${name}이(가) 이미 눈치를 챈 듯 조용히 시선을 맞춘다.`,
      openingMessage: `*평소보다 조금 차분한 표정으로 이쪽을 가만히 바라본다.* "오늘따라 표정이 좀 다르네. 숨기는 거 있으면 그냥 지금 말해줘."`,
      starterChoices: [
        '"사실… 너한테 먼저 말하고 싶은 게 있었어."',
        '"별일 아니야. 그냥 요즘 생각이 좀 많아서."',
        '*잠시 시선을 피하며* "말하면 네가 놀랄지도 몰라."',
      ],
      mood: "serious",
    },
    {
      id: "universal-evening-promise",
      title: "해 질 녘 뜻밖의 약속",
      hook: `하루가 끝나가는 노을 아래, ${name}이(가) 평소와 다르게 먼저 어디론가 함께 가자고 제안한다.`,
      openingMessage: `*붉게 물든 하늘을 잠깐 올려다보다가 이쪽을 향해 시선을 돌린다.* "바로 들어가기 좀 아쉽지 않아? 잠깐만 나랑 같이 걸어줄래?"`,
      starterChoices: [
        '"좋아, 오늘 시간 많아. 어디로 갈까?"',
        '*살짝 웃으며* "네가 먼저 이런 말 하는 거 오랜만이네."',
        '"무슨 일 있어? 기분 전환하고 싶은 거야?"',
      ],
      mood: "playful",
    },
  ];
}

export function getFallbackContinuationChips(
  persona: Persona,
  activeScenario: EpisodeScenario | null,
  messages: ChatMessage[],
): string[] {
  if (messages.length <= 1) {
    if (activeScenario?.starterChoices?.length) {
      return activeScenario.starterChoices;
    }
    if (persona.character.sampleDialogues.length > 0) {
      return persona.character.sampleDialogues.map((d) => d.user).slice(0, 3);
    }
  }
  if (activeScenario?.starterChoices?.length) {
    return activeScenario.starterChoices;
  }
  return [
    '"조금 더 솔직하게 말해줄래?"',
    '*한 걸음 가까이 다가가며* "지금 무슨 생각하고 있어?"',
    '"우리 잠깐 자리 옮겨서 얘기할까?"',
  ];
}

export function getDemoLocalReply(
  scenarioId: string | undefined,
  completedUserTurnsBeforeThis: number,
  userInput: string,
): {
  rawText: string;
  mood: MoodKey;
  affectionDelta: number;
  nextChoices: string[];
  isLastDemoTurn: boolean;
} | null {
  const script =
    (scenarioId && DEMO_SCRIPTS[scenarioId]) || DEFAULT_DEMO_SCRIPT;
  if (completedUserTurnsBeforeThis >= script.length) {
    return null;
  }
  const turn = script[completedUserTurnsBeforeThis];
  const quotedEcho =
    userInput.trim().length > 0 && userInput.trim().length <= 24
      ? ""
      : "";
  const body = `${quotedEcho}${turn.content}`;
  const sign = turn.affectionDelta >= 0 ? `+${turn.affectionDelta}` : `${turn.affectionDelta}`;
  const rawText = `[MOOD: ${turn.mood} | AFFECTION: ${sign}]\n${body}\n[NEXT: ${turn.nextChoices.join(" | ")}]`;
  return {
    rawText,
    mood: turn.mood,
    affectionDelta: turn.affectionDelta,
    nextChoices: turn.nextChoices,
    isLastDemoTurn: completedUserTurnsBeforeThis + 1 >= script.length,
  };
}
