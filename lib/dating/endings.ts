import { DATING_CHARACTERS, getEpisodeScenario } from "./characters";
import {
  clampInnerThought,
  countMemoryClues,
  extractShortClueLabel,
} from "./scoring";
import {
  MAX_AFFINITY,
  MAX_FORCED_EXIT_THOUGHT_LENGTH,
  MAX_INNER_THOUGHT_LENGTH,
  MIN_AFFINITY,
  type CharacterProgress,
  type DatingCharacter,
  type EndingEpilogue,
  type EndingTier,
  type EndingType,
  type EpisodeNumber,
  type ResultCard,
  type RivalPingEvent,
  type SeasonFinalResult,
  type UnchosenReaction,
} from "./types";

export interface ResolvedEndingBranch {
  endingTier: EndingTier;
  endingCode: string;
  endingTitle: string;
  endingSubtitle: string;
}

export function resolveEndingBranch(params: {
  character: DatingCharacter;
  episode: EpisodeNumber;
  affinity: number;
  passScore: number;
  matched: boolean;
  userWantsNextDate: boolean;
  endingType: EndingType;
  memorySummary: string;
  warningCount?: number;
  unlockedHiddenEnding?: boolean;
}): ResolvedEndingBranch {
  const {
    character,
    episode,
    affinity,
    passScore,
    matched,
    userWantsNextDate,
    endingType,
    memorySummary,
    warningCount = 0,
    unlockedHiddenEnding = false,
  } = params;

  // 1) BAD — FORCED_EXIT (any episode)
  if (endingType === "FORCED_EXIT") {
    if (character.id === "siwoo_02") {
      return {
        endingTier: "BAD",
        endingCode: "bad_forced_exit",
        endingTitle: "셔터가 내려간 자리",
        endingSubtitle: "선을 넘은 순간, 시우가 웃음을 거두고 돌아섰어요",
      };
    }
    if (character.id === "taeo_03") {
      return {
        endingTier: "BAD",
        endingCode: "bad_forced_exit",
        endingTitle: "식어버린 첫 잔",
        endingSubtitle: "태오가 조용히 잔을 치우고 만남을 마무리했어요",
      };
    }
    return {
      endingTier: "BAD",
      endingCode: "bad_forced_exit",
      endingTitle: "닫혀버린 블라인드",
      endingSubtitle: "기본 예의가 무너져 서준이 먼저 자리를 떠났어요",
    };
  }

  // 2) EP.03 GRAND FINALE — Full 6-Tier Ending Matrix
  if (episode === 3) {
    if (matched) {
      const secret = character.secretEnding;
      const clueCount = countMemoryClues(memorySummary);
      const hasFirstMove = Boolean(
        unlockedHiddenEnding || endingType === "EARLY_MATCH",
      );
      const qualifiesSecret =
        Boolean(secret) &&
        ((character.id === "seojun_01" && affinity >= 95 && clueCount >= 3) ||
          (character.id === "siwoo_02" && hasFirstMove) ||
          (character.id === "taeo_03" && affinity >= 95 && warningCount === 0));

      if (qualifiesSecret && secret) {
        return {
          endingTier: "SECRET",
          endingCode: secret.code,
          endingTitle: secret.title,
          endingSubtitle: secret.subtitle,
        };
      }

      if (affinity >= 90 || endingType === "EARLY_MATCH") {
        return {
          endingTier: "TRUE",
          endingCode: "true_couple",
          endingTitle: "오늘부터 1일 · 확신의 연인",
          endingSubtitle: "망설임 없는 직진 고백으로 완벽하게 이어진 밤",
        };
      }

      return {
        endingTier: "NORMAL",
        endingCode: "normal_couple",
        endingTitle: "조심스러운 시작 · 설레는 연인",
        endingSubtitle: "세 번의 만남 끝에 서로를 선택한 담백한 커플 엔딩",
      };
    }

    // EP.03 Not matched: separate warm SOME ending (70~84) from FRIEND/COOL ending
    if (userWantsNextDate && affinity >= 70) {
      return {
        endingTier: "SOME",
        endingCode: "open_some",
        endingTitle: "아슬아슬한 썸 유지",
        endingSubtitle:
          "아직 고백은 아껴뒀지만, 다음 주에 또 만날 여운이 남은 밤",
      };
    }

    return {
      endingTier: "FRIEND",
      endingCode: userWantsNextDate ? "missed_signal" : "good_friend",
      endingTitle: userWantsNextDate
        ? "기분 좋은 인연으로"
        : "각자의 길 · 다른 인연",
      endingSubtitle: userWantsNextDate
        ? "연인으로 넘어가진 못했지만 좋은 기억으로 남은 만남"
        : "당신의 선택을 존중하며 담백하게 마무리한 만남",
    };
  }

  // 3) EP.01 / EP.02 Intermediate Episode Endings
  if (endingType === "EARLY_MATCH") {
    return {
      endingTier: "TRUE",
      endingCode: `ep${episode}_first_move`,
      endingTitle: "FIRST MOVE · 먼저 다가온 시그널",
      endingSubtitle: "6턴을 기다리지 못하고 상대가 먼저 애프터를 신청했어요",
    };
  }

  if (matched) {
    return {
      endingTier: "NORMAL",
      endingCode: `ep${episode}_matched`,
      endingTitle:
        episode === 1
          ? "블라인드 해제 · 첫 대면 확정"
          : "깊어진 온도 · 세 번째 약속",
      endingSubtitle:
        episode === 1
          ? "목소리와 티키타카로 마음을 열어 비주얼이 공개되었어요"
          : "기억을 이어간 대면 데이트 끝에 다음 약속이 잡혔어요",
    };
  }

  if (userWantsNextDate && affinity >= passScore - 15) {
    return {
      endingTier: "SOME",
      endingCode: `ep${episode}_near_some`,
      endingTitle: "한 끗 차의 아슬아슬한 여운",
      endingSubtitle:
        "조금만 더 다가갔다면 마음이 열렸을 아까운 온도였어요",
    };
  }

  return {
    endingTier: "FRIEND",
    endingCode: userWantsNextDate ? `ep${episode}_missed` : `ep${episode}_declined`,
    endingTitle: userWantsNextDate ? "엇갈린 시그널" : "다른 인연 선택",
    endingSubtitle: userWantsNextDate
      ? "아직 서로의 결이 완전히 맞닿지 않았어요"
      : "새로운 인연을 향해 여기서 인사를 나눴어요",
  };
}

export function buildEndingEpilogueFallback(params: {
  character: DatingCharacter;
  episode: EpisodeNumber;
  endingTier: EndingTier;
  memorySummary: string;
  userWantsNextDate: boolean;
}): EndingEpilogue {
  const { character, episode, endingTier, memorySummary, userWantsNextDate } =
    params;
  const clue = extractShortClueLabel(memorySummary);
  const clueRef = clue ? `"${clue}"` : "오늘 나눈 이야기";

  if (endingTier === "BAD") {
    if (character.id === "siwoo_02") {
      return {
        afterHoursText:
          "오늘 자리는 여기까지가 맞는 것 같네요. 조심히 들어가세요.",
        afterHoursTime: "오후 9:14",
        epilogueStory:
          "짧은 인사 이후 시우의 프로필 사진은 조용히 비공개로 바뀌었다. 가벼워 보이던 눈빛 뒤에 누구보다 분명한 선이 있었다는 걸 뒤늦게 깨달은 밤이었다.",
      };
    }
    if (character.id === "taeo_03") {
      return {
        afterHoursText:
          "오늘 만남은 서로 여기까지로 정리하겠습니다. 편히 쉬세요.",
        afterHoursTime: "오후 10:08",
        epilogueStory:
          "태오는 별다른 설명 없이 정중한 한 줄만 남긴 채 대화를 닫았다. 어른스러운 여유는 어디까지나 기본적인 예의 위에서만 허락되는 것이었다.",
      };
    }
    return {
      afterHoursText:
        "죄송하지만 오늘 이후로 다시 뵙기는 어려울 것 같습니다. 조심히 귀가하세요.",
      afterHoursTime: "오후 9:32",
      epilogueStory:
        "항상 다정하던 서준이었지만 마지막 메시지만큼은 흔들림이 없었다. 블라인드 너머의 진심은 끝내 열리지 않은 채 그날의 빗속에 남았다.",
    };
  }

  if (endingTier === "SECRET") {
    if (character.id === "seojun_01") {
      return {
        afterHoursText: `집에 잘 들어가셨죠? 아까 보여드린 스케치북 마지막 장에 ${clue ? `${clue} 자리` : "우리 자리"}도 새로 그려놨어요. 내일 점심, 같이 먹어줄래요?`,
        afterHoursTime: "오후 11:48",
        epilogueStory: `2주 뒤 주말, 서준의 작업실 책상 위엔 1화 블라인드 날부터 몰래 적어둔 ${clueRef} 메모와 새 도면이 나란히 놓여 있었다. 연필을 내려놓으며 귀 끝이 빨개진 그가 웃었다. “이제 이 공간, 혼자서는 못 채우겠어요.”`,
      };
    }
    if (character.id === "siwoo_02") {
      return {
        afterHoursText: `방금 현상소 맡겼어요. 아껴둔 마지막 필름 한 컷, 진짜 잘 나왔을 거거든요? 내일 같이 찾으러 가요. 안 오면 집 앞으로 데리러 갈지도 몰라요.`,
        afterHoursTime: "오전 12:14",
        epilogueStory: `2주 뒤 오후, 서울숲 햇살 아래에서 시우가 인화한 사진 한 장을 건넸다. 장난기 싹 빠진 청록빛 눈동자가 똑바로 시선을 붙잡았다. “이제 제 프레임엔 다른 사람 못 담아요. 책임지셔야죠.”`,
      };
    }
    return {
      afterHoursText: `방금 가게 셔터 내렸어요. 오늘 따둔 와인 반 병 남았는데, 주말 마감 후에 또 들러줄래요? 그땐 셰프 말고 강태오로 기다리고 있을게요.`,
      afterHoursTime: "오전 12:36",
      epilogueStory: `2주 뒤 금요일 밤, 불 꺼진 성수동 와인바 구석 테이블에 잔 두 개가 놓여 있었다. ${clueRef} 취향까지 완벽히 맞춘 플레이트를 밀어주며 태오가 낮게 웃었다. “영업 끝났으니까, 이제 마음껏 신경 써도 되죠.”`,
    };
  }

  if (endingTier === "TRUE") {
    if (character.id === "siwoo_02") {
      return {
        afterHoursText:
          episode === 3
            ? `집 도착하자마자 톡 보내는 거 좀 티 나나요? ${clue ? `${clue} 얘기` : "오늘 웃던 표정"} 계속 생각나서 잠이 안 와요. 오늘부터 1일 맞죠?`
            : `6턴까지 기다리긴 진짜 무리였어요. ${clue ? `${clue} 취향` : "오늘 목소리"} 기억해 뒀으니까 다음엔 얼굴 보고 바로 이어가요!`,
        afterHoursTime: "오후 11:37",
        epilogueStory:
          episode === 3
            ? "그날 밤 이후 시우의 장난기 어린 톡은 매일 아침의 루틴이 되었다. 가볍게 툭 던지던 농담 사이로, 어느새 숨길 수 없는 직진 진심이 꽉 채워지기 시작했다."
            : "예정된 시간을 다 채우기도 전에 마음이 통했다. 다음 만남을 기다리는 며칠이 유독 느리게 흘러갔다.",
      };
    }
    if (character.id === "taeo_03") {
      return {
        afterHoursText:
          episode === 3
            ? `잘 들어갔어요? 원래 밤늦게 먼저 연락하는 편 아닌데, 오늘은 목소리 한 번만 더 듣고 싶네요. …이제 진짜 내 사람 맞죠?`
            : `솔직히 끝까지 여유 부릴 자신이 없었어요. 다음엔 가림막 치우고 제대로 마주 앉아요. ${clue ? `${clue}도` : "좋아하실 만한 것도"} 챙겨둘게요.`,
        afterHoursTime: "오전 12:09",
        epilogueStory:
          episode === 3
            ? "늘 여유롭던 태오가 퇴근길마다 먼저 안부를 묻기 시작했다. 말수는 여전히 담백했지만, 그의 시간표 한가운데엔 어느새 당신의 이름이 가장 먼저 적혀 있었다."
            : "낮은 저음에 실린 확신 덕분에 밤공기가 유독 따뜻하게 느껴졌다. 두 사람 사이의 온도는 이미 한 계단 훌쩍 올라가 있었다.",
      };
    }
    return {
      afterHoursText:
        episode === 3
          ? `도착하셨어요? 집에 오는 내내 혼자 웃다가 지하철 한정거장 지나칠 뻔했어요. 내일도 바로 보고 싶은데… 저 너무 직진인가요?`
          : `아까 너무 성급했나 싶어 지금 귀가 아직도 뜨겁네요. 그래도 먼저 말하길 진짜 잘한 것 같아요. 다음 만남, 벌써 기다려져요.`,
      afterHoursTime: "오후 11:29",
      epilogueStory:
        episode === 3
          ? `다음 주말, 서준은 ${clueRef} 취향을 빼곡히 챙긴 데이트 코스를 준비해 나타났다. 여전히 작은 말에도 귀 끝이 붉어지지만, 당신의 손을 잡는 순간만큼은 단 한 번도 망설이지 않았다.`
          : "블라인드 너머의 떨림이 확신으로 바뀌는 순간이었다. 다음 에피소드에서 마주할 얼굴이 벌써부터 선명하게 그려졌다.",
    };
  }

  if (endingTier === "NORMAL") {
    if (character.id === "siwoo_02") {
      return {
        afterHoursText:
          episode === 3
            ? `잘 들어가셨어요? 오늘 진짜 오래 기억에 남을 것 같아요. 다음 주말엔 제가 사진 예쁘게 찍어드릴게요, 약속!`
            : `오늘 티키타카 꽤 반칙이었는데요? ${clue ? `${clue}` : "오늘 얘기"} 메모해 뒀으니까 다음엔 얼굴 보고 제대로 이어가요.`,
        afterHoursTime: "오후 11:18",
        epilogueStory:
          episode === 3
            ? "서로의 속도를 존중하며 시작된 연애는 여름 바람처럼 청량했다. 장난과 진심 사이에서 두 사람만의 리듬이 자연스럽게 맞춰져 갔다."
            : "가벼운 농담 속에 분명한 설렘이 남았다. 다음 만남에서 어떤 표정으로 마주하게 될지 기분 좋은 기대감이 번졌다.",
      };
    }
    if (character.id === "taeo_03") {
      return {
        afterHoursText:
          episode === 3
            ? `조심히 들어갔죠? 세 번 만나는 동안 참 편하고 좋았어요. 앞으로의 주말도 천천히 같이 채워가요.`
            : `오늘 대화 꽤 괜찮았어요. ${clue ? `${clue} 얘기` : "아까 하신 말씀"} 기억해 둘게요. 다음 약속 때 다시 뵙죠.`,
        afterHoursTime: "오후 11:44",
        epilogueStory:
          episode === 3
            ? "과장 없는 다정함과 안정된 호흡 속에서 두 사람은 자연스럽게 연인이 되었다. 조용한 저녁마다 와인잔을 부딪치는 시간이 일상이 되었다."
            : "절제된 인사 뒤에 은근한 여운이 길게 남았다. 다음 자리의 온도가 벌써부터 궁금해졌다.",
      };
    }
    return {
      afterHoursText:
        episode === 3
          ? `집에 잘 들어가셨죠? 오늘 정말 감사했어요. 서툴러도 진심으로 잘해드리고 싶어요. 잘 자요.`
          : `오늘 시간 정말 빨리 갔네요. ${clue ? `${clue}` : "오늘 나눈 얘기"} 꼭 기억해 둘게요. 다음 만남 기대하고 있을게요!`,
      afterHoursTime: "오후 11:12",
      epilogueStory:
        episode === 3
          ? "블라인드 첫날의 작은 설렘이 세 번의 계절 같은 만남을 지나 진짜 연애로 이어졌다. 서로의 사소한 취향을 기억해 주는 따뜻한 날들이 시작되었다."
          : "차분하지만 분명한 호감이 전해졌다. 다음 에피소드에서 이어질 대화가 기분 좋게 기다려졌다.",
    };
  }

  if (endingTier === "SOME") {
    if (character.id === "siwoo_02") {
      return {
        afterHoursText: `오늘 고백은 조금 아껴둘게요. 대신 다음 주에 필름 찾으러 갈 때 같이 가줄 거죠? 아직 끝난 거 아니에요.`,
        afterHoursTime: "오후 11:24",
        epilogueStory:
          "연인이라고 부르기엔 한 뼘 모자랐지만, 그렇다고 스쳐 지나가기엔 서로가 너무 신경 쓰였다. 아슬아슬한 썸의 온도는 다음 주말까지 기분 좋게 이어졌다.",
      };
    }
    if (character.id === "taeo_03") {
      return {
        afterHoursText: `아직은 조금 더 알아가고 싶네요. 급하게 결론 내리지 말고, 다음 주에 한 잔 더 하면서 천천히 얘기해요.`,
        afterHoursTime: "오후 11:51",
        epilogueStory:
          "확신의 한 걸음 직전에서 멈춘 밤이었지만, 태오의 메시지는 분명히 다음을 열어두고 있었다. 조금만 더 솔직해지면 곧바로 선을 넘을 듯한 묘한 텐션이 남았다.",
      };
    }
    return {
      afterHoursText: `아직 조심스러운 마음도 있지만, 여기서 끝내기엔 계속 생각날 것 같아요. 혹시 다음 주에 커피 한 잔만 더 같이해도 될까요?`,
      afterHoursTime: "오후 11:19",
      epilogueStory:
        "커트라인 문턱에서 살짝 엇갈렸지만, 서준의 다정한 여운은 쉽게 식지 않았다. 한 번만 더 솔직한 마음을 건네면 금세 연인으로 이어질 것 같은 설레는 썸이 계속되었다.",
    };
  }

  // FRIEND / COOL
  if (!userWantsNextDate) {
    return {
      afterHoursText: `오늘 솔직하게 이야기해 주셔서 고마웠어요. 좋은 인연 꼭 만나시길 진심으로 응원할게요.`,
      afterHoursTime: "오후 10:42",
      epilogueStory: `${character.name}은(는) 당신의 선택을 담백하게 존중하며 깔끔한 인사를 남겼다. 엇갈린 자리였지만 기분 나쁜 여운 없이 산뜻하게 마무리되었다.`,
    };
  }
  return {
    afterHoursText: `오늘 즐거웠어요. 연인보다는 편하게 안부 묻는 좋은 인연으로 남는 게 더 잘 어울릴 것 같아요. 늘 건강하세요!`,
    afterHoursTime: "오후 10:55",
    epilogueStory:
      "서로의 결이 완전히 맞닿지는 않았지만 어색하지 않은 담백한 마침표가 찍혔다. 다시 처음부터 다른 대화를 시도하면 전혀 다른 결말이 열릴지도 모른다.",
  };
}

function isPositiveOnlyThought(thought: string): boolean {
  return /(꼭 다시 보고|내 사람|반해|고백하고|설렌다|빨리 보고)/.test(thought);
}

export function evaluateFinalChoice(params: {
  character: DatingCharacter;
  episode: EpisodeNumber;
  affinity: number;
  userWantsNextDate: boolean;
  memorySummary: string;
  endingType?: EndingType;
  wasAlreadyRevealed?: boolean;
  warningCount?: number;
  unlockedHiddenEnding?: boolean;
  epilogueOverride?: EndingEpilogue;
  draft?: Partial<
    Pick<
      ResultCard,
      "innerThought" | "rememberedPoint" | "highlightReason" | "retryHint"
    >
  >;
}): {
  isMatched: boolean;
  isCharacterRevealed: boolean;
  nextEpisode: 1 | 2 | 3 | null;
  resultCard: ResultCard;
} {
  const {
    character,
    episode,
    affinity,
    userWantsNextDate,
    memorySummary,
    endingType = "NORMAL_END",
    wasAlreadyRevealed = episode > 1,
    warningCount = 0,
    unlockedHiddenEnding = false,
    epilogueOverride,
    draft,
  } = params;
  const scenario = getEpisodeScenario(character, episode);
  const safeAffinity = Math.max(
    MIN_AFFINITY,
    Math.min(MAX_AFFINITY, Math.round(affinity)),
  );
  const characterAccepted =
    endingType === "EARLY_MATCH" ? true : safeAffinity >= scenario.passScore;
  const isMatched =
    endingType === "EARLY_MATCH"
      ? true
      : Boolean(userWantsNextDate && characterAccepted);
  const isFinalCouple = Boolean(isMatched && episode === 3);
  const isCharacterRevealed = Boolean(wasAlreadyRevealed || isMatched);
  const nextEpisode: 1 | 2 | 3 | null =
    isMatched && episode < 3 ? ((episode + 1) as 2 | 3) : null;

  const resolvedUserWants =
    endingType === "EARLY_MATCH" ? true : userWantsNextDate;
  const branch = resolveEndingBranch({
    character,
    episode,
    affinity: safeAffinity,
    passScore: scenario.passScore,
    matched: isMatched,
    userWantsNextDate: resolvedUserWants,
    endingType,
    memorySummary,
    warningCount,
    unlockedHiddenEnding,
  });

  let innerThought = draft?.innerThought?.trim() || "";
  if (endingType === "EARLY_MATCH") {
    innerThought =
      innerThought || "6턴을 기다릴 수 없었다. 꼭 얼굴 보고 싶다.";
  } else if (!userWantsNextDate) {
    innerThought = characterAccepted
      ? "아쉽지만 오늘의 설렘은 오래 남을 것 같다."
      : "서로 결이 조금 달랐지만 좋은 경험이었다.";
  } else if (!innerThought) {
    if (branch.endingTier === "SECRET") {
      innerThought = "처음부터 끝까지, 온통 너로 채워진 시간이었다.";
    } else if (isFinalCouple) {
      innerThought = "이제는 정말 내 사람이 되어줬으면 좋겠다.";
    } else if (isMatched) {
      innerThought =
        episode === 1
          ? "목소리만으로 이렇게 설레다니, 빨리 보고 싶다."
          : "대화할수록 마음이 편해진다. 꼭 다시 보고 싶다.";
    } else if (branch.endingTier === "SOME") {
      innerThought = "고백은 아껴뒀지만, 다음 주에도 꼭 보고 싶다.";
    } else {
      innerThought = "조금 더 솔직한 이야기를 들어보고 싶었는데 아쉽다.";
    }
  } else if (!characterAccepted && isPositiveOnlyThought(innerThought)) {
    innerThought =
      branch.endingTier === "SOME"
        ? "조금만 더 가까워지면 확신이 설 것 같다."
        : "조금 더 가까워질 시간이 부족했던 것 같다.";
  }

  const clue = extractShortClueLabel(memorySummary);
  const rememberedPoint =
    draft?.rememberedPoint?.trim() ||
    (clue
      ? `"${clue}" 취향과 대화 분위기`
      : `${scenario.location}에서 나눈 담백한 첫인상`);

  const highlightReason =
    draft?.highlightReason?.trim() ||
    (branch.endingTier === "SECRET"
      ? `${character.secretEnding?.unlockHint || "시크릿 조건"} 달성으로 전용 엔딩 해금`
      : endingType === "EARLY_MATCH"
        ? "폭발적인 티키타카로 상대가 먼저 애프터를 신청함"
        : isMatched
          ? "진솔한 공감과 자연스러운 티키타카"
          : branch.endingTier === "SOME"
            ? "호감은 충분했지만 결정적 한 방이 살짝 아쉬워 썸으로 이어짐"
            : !userWantsNextDate
              ? "다른 인연을 선택해 여기서 마무리"
              : "서로의 취향과 속마음을 조금 더 열어보지 못함");

  const gap = Math.max(0, scenario.passScore - safeAffinity);
  const retryHint = !isMatched
    ? draft?.retryHint?.trim() ||
      (!userWantsNextDate
        ? `다른 인연을 탐색하거나 ${episode}화를 다시 플레이해 블라인드를 열어볼 수 있어요.`
        : branch.endingTier === "SOME"
          ? `고백 커트라인까지 딱 ${gap}점 차이의 아슬아슬한 썸이었어요! 다시 플레이할 땐 마지막 두 턴에 확신을 한 마디 더 건네 보세요.`
          : gap <= 12
            ? `커트라인까지 ${gap}점 차이였어요! 다시 플레이할 땐 취향과 공감을 한 문장 더 보태 보세요.`
            : `단답을 줄이고 ${scenario.subtitle}에 맞춰 취향·가치관을 적극적으로 공유해 보세요.`)
    : undefined;

  const epilogue =
    epilogueOverride ||
    buildEndingEpilogueFallback({
      character,
      episode,
      endingTier: branch.endingTier,
      memorySummary,
      userWantsNextDate: resolvedUserWants,
    });

  const resultCard: ResultCard = {
    episode,
    endingType,
    endingTier: branch.endingTier,
    endingCode: branch.endingCode,
    endingTitle: branch.endingTitle,
    endingSubtitle: branch.endingSubtitle,
    epilogue,
    innerThought: clampInnerThought(innerThought),
    rememberedPoint: rememberedPoint.slice(0, 140),
    highlightReason: highlightReason.slice(0, 140),
    finalAffinity: safeAffinity,
    matched: isMatched,
    passScore: scenario.passScore,
    characterAccepted,
    userWantsNextDate: resolvedUserWants,
    isFinalCouple,
    isForcedExit: false,
    isCharacterRevealed,
    retryHint,
    characterId: character.id,
    characterName: character.name,
    episodeTitle: scenario.title,
    createdAt: new Date().toISOString(),
  };

  return { isMatched, isCharacterRevealed, nextEpisode, resultCard };
}

export function buildForcedExitResultCard(params: {
  character: DatingCharacter;
  episode: EpisodeNumber;
  affinity: number;
  memorySummary: string;
  wasAlreadyRevealed?: boolean;
  epilogueOverride?: EndingEpilogue;
  draft?: Partial<
    Pick<
      ResultCard,
      "innerThought" | "rememberedPoint" | "highlightReason" | "retryHint"
    >
  >;
}): ResultCard {
  const {
    character,
    episode,
    affinity,
    memorySummary,
    wasAlreadyRevealed = episode > 1,
    epilogueOverride,
    draft,
  } = params;
  const scenario = getEpisodeScenario(character, episode);
  const safeAffinity = Math.max(
    MIN_AFFINITY,
    Math.min(MAX_AFFINITY, Math.round(affinity)),
  );
  const clue = extractShortClueLabel(memorySummary);
  const branch = resolveEndingBranch({
    character,
    episode,
    affinity: safeAffinity,
    passScore: scenario.passScore,
    matched: false,
    userWantsNextDate: false,
    endingType: "FORCED_EXIT",
    memorySummary,
  });
  const epilogue =
    epilogueOverride ||
    buildEndingEpilogueFallback({
      character,
      episode,
      endingTier: "BAD",
      memorySummary,
      userWantsNextDate: false,
    });

  return {
    episode,
    endingType: "FORCED_EXIT",
    endingTier: branch.endingTier,
    endingCode: branch.endingCode,
    endingTitle: branch.endingTitle,
    endingSubtitle: branch.endingSubtitle,
    epilogue,
    innerThought: clampInnerThought(
      draft?.innerThought?.trim() || "예의가 없어 자리를 끝냈다.",
      MAX_FORCED_EXIT_THOUGHT_LENGTH,
    ),
    rememberedPoint: (
      draft?.rememberedPoint?.trim() ||
      (clue
        ? `"${clue}" 이야기 이후 선을 넘은 언행`
        : "서로의 기본 예의가 지켜지지 못한 만남")
    ).slice(0, 140),
    highlightReason: (
      draft?.highlightReason?.trim() ||
      "무례하거나 선을 넘는 발언으로 상대가 먼저 자리를 떠남"
    ).slice(0, 140),
    finalAffinity: safeAffinity,
    matched: false,
    passScore: scenario.passScore,
    characterAccepted: false,
    userWantsNextDate: false,
    isFinalCouple: false,
    isForcedExit: true,
    isCharacterRevealed: Boolean(wasAlreadyRevealed),
    retryHint: (
      draft?.retryHint?.trim() ||
      `블라인드 해제에 실패했어요. 기본적인 예의를 지켜 ${character.name}과 다시 대화를 시작해 보세요.`
    ).slice(0, 200),
    characterId: character.id,
    characterName: character.name,
    episodeTitle: scenario.title,
    createdAt: new Date().toISOString(),
  };
}

export function hasFinishedEpisode1(prog?: CharacterProgress): boolean {
  if (!prog) return false;
  return Boolean(
    prog.completedEpisodes.includes(1) ||
      prog.isRevealed ||
      prog.isEnded ||
      prog.isFinalCouple ||
      prog.finalizedResultCard,
  );
}

export function isSelectableForSeasonFinal(prog?: CharacterProgress): boolean {
  if (!prog) return false;
  if (!hasFinishedEpisode1(prog)) return false;
  if (
    prog.finalizedResultCard?.isForcedExit ||
    prog.finalizedResultCard?.endingType === "FORCED_EXIT"
  ) {
    return false;
  }
  // Matching and portrait access are separate: a locked matched partner is still selectable.
  return Boolean(
    prog.isRevealed ||
      prog.finalizedResultCard?.matched ||
      prog.isFinalCouple ||
      prog.finalizedResultCard?.endingTier === "SOME",
  );
}

export function getFinalChoiceAppealLine(
  character: DatingCharacter,
  prog?: CharacterProgress,
): string {
  const selectable = isSelectableForSeasonFinal(prog);
  if (!selectable) {
    return prog?.finalizedResultCard?.isForcedExit
      ? "먼저 자리를 떠났습니다."
      : "블라인드가 열리지 않아 인연이 닿지 않았습니다.";
  }
  const reachedEp3 = Boolean(
    prog?.isFinalCouple || prog?.completedEpisodes.includes(3),
  );
  if (character.id === "siwoo_02") {
    return reachedEp3
      ? "고민 오래 하시네요? 저 아니면 나중에 좀 많이 후회할 텐데. 이쪽으로 와요."
      : "아직 다 못 보여드린 게 많은데… 솔직히 저 선택하면 제일 재밌을 거예요.";
  }
  if (character.id === "taeo_03") {
    return reachedEp3
      ? "길게 말 안 할게요. 오늘 밤, 내 옆자리는 이미 비워뒀습니다. 이쪽으로 와요."
      : "서두르진 않겠지만, 저 놓치면 꽤 아까울 텐데요. 편하게 선택하세요.";
  }
  return reachedEp3
    ? "솔직히 지금 손이 좀 떨리네요… 다른 분 말고, 저 선택해 주실 거죠?"
    : "짧았지만 계속 생각났어요. 다음 이야기도 꼭 저랑 이어가 주셨으면 좋겠어요.";
}

function buildUnchosenReaction(
  character: DatingCharacter,
  prog?: CharacterProgress,
): UnchosenReaction {
  const revealed = Boolean(prog?.isRevealed);
  if (!revealed) {
    return {
      characterId: character.id,
      characterName: character.name,
      wasRevealed: false,
      line: "이번 시즌엔 끝내 얼굴을 마주하지 못한 채 스쳐 지나갔다.",
    };
  }
  if (character.id === "siwoo_02") {
    return {
      characterId: character.id,
      characterName: character.name,
      wasRevealed: true,
      line: "아, 진짜 졌네. 그래도 당신이랑 티키타카할 때가 제일 재밌었어요. 잘 지내요.",
    };
  }
  if (character.id === "taeo_03") {
    return {
      characterId: character.id,
      characterName: character.name,
      wasRevealed: true,
      line: "아쉽네요. 그래도 좋은 선택이었길 바랍니다. 와인 생각나면 가끔 들러요.",
    };
  }
  return {
    characterId: character.id,
    characterName: character.name,
    wasRevealed: true,
    line: "아쉽지만 웃으면서 보내드릴게요. 짧은 시간이었지만 진심으로 설렜어요.",
  };
}

export function evaluateSeasonFinalChoice(params: {
  chosenCharacterId: string | null;
  progressByCharacter: Record<string, CharacterProgress>;
}): SeasonFinalResult {
  const { chosenCharacterId, progressByCharacter } = params;
  const nowIso = new Date().toISOString();

  // Case 1: Solo Ending ("아무도 선택하지 않기")
  if (!chosenCharacterId) {
    const unchosenReactions = DATING_CHARACTERS.map((c) =>
      buildUnchosenReaction(c, progressByCharacter[c.id]),
    );
    return {
      chosenCharacterId: null,
      chosenCharacterName: null,
      endingTier: "SOLO",
      endingTitle: "나만의 계절 · 솔로 엔딩",
      endingSubtitle: "세 사람과의 설렘을 추억으로 남기고, 나만의 속도를 선택한 밤",
      finalSpeech:
        "억지로 맞추지 않고 내 마음에 가장 솔직했던 시즌. 다음 계절에는 또 어떤 새로운 인연이 기다리고 있을까.",
      epilogue: {
        afterHoursText:
          "오늘 세 사람과의 대화를 천천히 돌아보며, 잠시 나만의 시간을 갖기로 했다.",
        afterHoursTime: "오후 11:59",
        epilogueStory:
          "성수동의 빗소리, 연희동의 햇살, 그리고 와인바의 낮은 불빛까지. 이번 시즌의 모든 설렘은 엔딩 도감에 고스란히 기록되었고, 새로운 시즌의 문이 조용히 열렸다.",
      },
      unchosenReactions,
      resultCard: null,
      decidedAt: nowIso,
    };
  }

  const chosen =
    DATING_CHARACTERS.find((c) => c.id === chosenCharacterId) ||
    DATING_CHARACTERS[0];
  const prog = progressByCharacter[chosen.id];
  const unchosenReactions = DATING_CHARACTERS.filter(
    (c) => c.id !== chosen.id,
  ).map((c) => buildUnchosenReaction(c, progressByCharacter[c.id]));

  const affinity = Math.round(
    prog?.finalizedResultCard?.finalAffinity ?? prog?.carriedAffinity ?? 65,
  );
  const memorySummary = prog?.memorySummary || "";
  const completedCount = prog?.completedEpisodes.length ?? 0;
  const reachedEp3Couple = Boolean(
    prog?.isFinalCouple || prog?.completedEpisodes.includes(3),
  );
  const clueCount = countMemoryClues(memorySummary);
  const warningCount = prog?.activeSession?.warningCount ?? 0;
  const hasFirstMove = Boolean(prog?.unlockedHiddenEnding);
  const secret = chosen.secretEnding;

  let endingTier: EndingTier = "NORMAL";
  let endingCode = "season_normal_couple";
  let endingTitle = "설레는 시작 · 나의 다음은 너";
  let endingSubtitle = `${chosen.name}과(와) 새로운 계절을 함께 열었어요`;
  let finalSpeech = "";

  const qualifiesSecret =
    reachedEp3Couple &&
    Boolean(secret) &&
    ((chosen.id === "seojun_01" && affinity >= 95 && clueCount >= 3) ||
      (chosen.id === "siwoo_02" && hasFirstMove) ||
      (chosen.id === "taeo_03" && affinity >= 95 && warningCount === 0));

  if (qualifiesSecret && secret) {
    endingTier = "SECRET";
    endingCode = secret.code;
    endingTitle = secret.title;
    endingSubtitle = secret.subtitle;
    finalSpeech =
      chosen.id === "seojun_01"
        ? "1화 블라인드 날부터 몰래 적어둔 스케치북이에요. 이제 이 공간, 앞으로 계속 옆에서 같이 채워줄래요?"
        : chosen.id === "siwoo_02"
          ? "아껴둔 마지막 필름 한 컷, 방금 당신한테 썼어요. 이제 다른 사람은 제 프레임에 못 담아요. 책임지세요."
          : "셔터 내렸습니다. 오늘부터는 셰프 강태오 말고, 그냥 당신 남자 강태오로 옆에 앉아도 되죠?";
  } else if (
    (reachedEp3Couple && affinity >= 90) ||
    (completedCount >= 2 && hasFirstMove && affinity >= 85)
  ) {
    endingTier = "TRUE";
    endingCode = "season_true_couple";
    endingTitle = "오늘부터 1일 · 확신의 연인";
    endingSubtitle = `세 사람 중 망설임 없이 ${chosen.name}을(를) 선택한 완벽한 결말`;
    finalSpeech =
      chosen.id === "siwoo_02"
        ? "와… 진짜 저 고르신 거죠? 솔직히 심장 터질 뻔했어요. 이제 도망 못 가요, 오늘부터 1일이에요."
        : chosen.id === "taeo_03"
          ? "잘 오셨어요. 기다리는 동안 꽤 초조했는데… 이제 다른 사람 신경 쓰지 말고 나만 봐요."
          : "다행이다… 진짜 저 선택해 주셨네요. 앞으로 제일 잘해줄 자신 있어요. 이제 손 잡아도 되죠?";
  } else if (
    prog?.finalizedResultCard?.endingTier === "SOME" &&
    !prog.finalizedResultCard.matched
  ) {
    endingTier = "SOME";
    endingCode = "season_open_some";
    endingTitle = "아슬아슬한 썸 유지";
    endingSubtitle = "최종 선택으로 마음을 전했고, 다음 주부터 다시 시작되는 썸";
    finalSpeech =
      chosen.id === "siwoo_02"
        ? "어, 저 골라주신 거예요? 아직 고백은 조금 아껴둘게요. 대신 내일부터 진짜 자주 보자고요."
        : chosen.id === "taeo_03"
          ? "먼저 와주셨네요. 천천히 알아가자고 했는데… 아무래도 생각보다 빨리 가까워질 것 같습니다."
          : "먼저 선택해 주셔서 정말 고마워요. 조금 서툴렀던 만큼, 다음 주부터는 제가 더 솔직하게 다가갈게요.";
  } else {
    endingTier = "NORMAL";
    endingCode = "season_normal_couple";
    endingTitle =
      completedCount === 1
        ? "첫눈에 통하다 · 블라인드 커플"
        : "조심스러운 시작 · 설레는 연인";
    endingSubtitle =
      completedCount === 1
        ? "1화의 설렘과 비주얼 공개 직후, 망설임 없이 서로를 선택했어요"
        : `${chosen.name}과(와) 함께 다음 이야기를 써 내려가기로 했어요`;
    finalSpeech =
      chosen.id === "siwoo_02"
        ? "오, 안목 있으시네요! 아직 못 보여드린 매력이 훨씬 많으니까 앞으로 기대해도 좋아요."
        : chosen.id === "taeo_03"
          ? "괜찮은 선택 하셨네요. 우리 천천히, 오래 알아가 봐요. 다음 주말 비워두세요."
          : "저 선택해 주셔서 정말 감사해요. 앞으로 알아갈 날들이 벌써부터 너무 기대돼요.";
  }

  const epilogue = buildEndingEpilogueFallback({
    character: chosen,
    episode: 3,
    endingTier,
    memorySummary,
    userWantsNextDate: true,
  });

  const clue = extractShortClueLabel(memorySummary);
  const resultCard: ResultCard = {
    episode: 3,
    endingType: hasFirstMove ? "EARLY_MATCH" : "NORMAL_END",
    endingTier,
    endingCode,
    endingTitle,
    endingSubtitle,
    epilogue,
    innerThought: clampInnerThought(
      endingTier === "SECRET"
        ? "처음부터 끝까지, 온통 너로 채워진 시즌이었다."
        : endingTier === "TRUE"
          ? "세 사람 중 나를 골라줘서 정말 다행이다."
          : endingTier === "SOME"
            ? "먼저 손 내밀어 줬으니 이제 내가 다가갈 차례다."
            : "우리의 진짜 이야기는 지금부터 시작이다.",
    ),
    rememberedPoint: clue
      ? `"${clue}" 취향과 최종 선택의 순간`
      : "세 명 중 서로를 선택한 최종 선택의 밤",
    highlightReason:
      endingTier === "SECRET"
        ? `${secret?.unlockHint || "시크릿 조건"} 달성 후 최종 선택으로 전용 엔딩 해금`
        : `${completedCount}개 에피소드 진행 후 최종 선택에서 ${chosen.name} 선택`,
    finalAffinity: affinity,
    matched: endingTier !== "SOME",
    passScore: 85,
    characterAccepted: endingTier !== "SOME",
    userWantsNextDate: true,
    isFinalCouple: endingTier !== "SOME",
    isForcedExit: false,
    isCharacterRevealed: true,
    characterId: chosen.id,
    characterName: chosen.name,
    episodeTitle: `FINAL CHOICE · ${endingTitle}`,
    createdAt: nowIso,
  };

  return {
    chosenCharacterId: chosen.id,
    chosenCharacterName: chosen.name,
    endingTier,
    endingTitle,
    endingSubtitle,
    finalSpeech,
    epilogue,
    unchosenReactions,
    resultCard,
    decidedAt: nowIso,
  };
}

export function pickRivalTemptationPing(params: {
  currentPartnerId: string;
  progressByCharacter: Record<string, CharacterProgress>;
  hasSwitchedPartner?: boolean;
  rivalPingTriggered?: boolean;
  randomFn?: () => number;
}): RivalPingEvent | null {
  const {
    currentPartnerId,
    progressByCharacter,
    hasSwitchedPartner = false,
    rivalPingTriggered = false,
    randomFn = Math.random,
  } = params;

  // Only once per season, never after already switching
  if (hasSwitchedPartner || rivalPingTriggered) return null;

  const currentPartner = DATING_CHARACTERS.find(
    (c) => c.id === currentPartnerId,
  );
  if (!currentPartner) return null;

  // Eligible rivals: unchosen characters who passed EP.01 (revealed) and weren't FORCED_EXIT
  const candidates = DATING_CHARACTERS.filter((c) => {
    if (c.id === currentPartnerId) return false;
    const prog = progressByCharacter[c.id];
    if (!prog?.isRevealed) return false;
    if (
      prog.finalizedResultCard?.isForcedExit ||
      prog.finalizedResultCard?.endingType === "FORCED_EXIT"
    ) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) return null;

  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(randomFn() * candidates.length)),
  );
  const rival = candidates[idx];
  const rivalProg = progressByCharacter[rival.id];
  const clue = extractShortClueLabel(rivalProg?.memorySummary || "");

  let message = "";
  let sentTime = "오후 9:34";

  if (rival.id === "siwoo_02") {
    sentTime = "오후 9:27";
    message = clue
      ? `지금 ${currentPartner.name} 씨랑 계신 거 아는데… 솔직히 그냥 못 보내겠어서요. 1화 때 "${clue}" 얘기하던 거 아직도 자꾸 생각나거든요? 혹시 마음 조금이라도 흔들리면, 지금 저한테 갈아타실래요?`
      : `지금 ${currentPartner.name} 씨랑 데이트 중인 거 아는데, 방해 좀 할게요. 솔직히 아까부터 계속 신경 쓰여서 잠이 안 오거든요? 지금이라도 저한테 오시면 절대 후회 안 하게 해드릴게요.`;
  } else if (rival.id === "taeo_03") {
    sentTime = "오후 9:46";
    message = clue
      ? `지금 연락하면 반칙인 거 알아요. 근데 선택 끝나고도 "${clue}" 얘기하던 목소리가 계속 남네요. 자리 비워두고 기다릴 테니, 마음이 조금이라도 기울면 지금 이쪽으로 와요.`
      : `지금 연락하는 거 좀 반칙인 거 아는데, 그냥 넘어가면 후회할 것 같아서요. ${currentPartner.name} 씨랑 있어도 혹시 제 생각 한 번이라도 났다면, 지금 이쪽으로 오실래요?`;
  } else {
    sentTime = "오후 9:18";
    message = clue
      ? `지금 ${currentPartner.name} 씨랑 계신 거 알면서 연락드려 죄송해요. 근데 "${clue}" 좋아하신다던 얘기가 계속 맴돌아서 용기 내 봤어요. 혹시 마음이 조금이라도 흔들린다면… 지금 저한테 와주실 수 있어요?`
      : `방해되면 어쩌나 한참 고민하다가 보냅니다. 선택은 존중하지만, 1화 때 나눈 대화가 계속 마음에 남아서요. 혹시 지금 조금이라도 흔들리신다면, 저한테 한 번만 더 기회 주실래요?`;
  }

  return {
    rivalCharacterId: rival.id,
    rivalCharacterName: rival.name,
    message,
    sentTime,
    fromPartnerId: currentPartner.id,
    fromPartnerName: currentPartner.name,
  };
}
