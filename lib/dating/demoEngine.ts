import { getEpisodeScenario } from "./characters";
import {
  buildForcedExitResultCard,
  evaluateFinalChoice,
} from "./endings";
import {
  applyAffinity,
  clampAffinityDelta,
  compressMemorySummary,
  computeMoodSignal,
  extractShortClueLabel,
  isEligibleForEarlyMatch,
} from "./scoring";
import {
  MAX_TURNS_PER_EPISODE,
  type BoundaryLevel,
  type DatingCharacter,
  type DatingChatResponse,
  type DatingHistoryItem,
  type DatingSession,
  type EpisodeNumber,
} from "./types";

export function buildPersonalizedOpeningFallback(
  character: DatingCharacter,
  episode: EpisodeNumber,
  memorySummary: string,
  wasOnHold = false,
  switchedFromName?: string,
): string {
  const scenario = getEpisodeScenario(character, episode);
  const clue = extractShortClueLabel(memorySummary);

  if (episode === 2 && switchedFromName) {
    if (character.id === "siwoo_02") {
      return `(놀란 듯 눈이 커지더니 천천히 장난기 어린 미소가 번진다) 어… 진짜 오신 거예요? 솔직히 연락 보내놓고 안 오실 줄 알고 카메라만 만지작거렸거든요. ${clue ? `기억해 둔 "${clue}"도 챙겨왔는데, ` : ""}이쪽으로 오신 거 절대 후회 안 하게 해드릴게요.`;
    }
    if (character.id === "taeo_03") {
      return `(잔을 내려놓으며 낮게 숨을 내쉰다) 진짜 오셨네요. …잘 오셨어요. ${clue ? `지난번에 얘기하셨던 "${clue}" 준비해 두고 기다렸어요. ` : ""}이제 다른 사람 생각은 여기서 끝내고, 오늘 밤은 나한테만 집중해요.`;
    }
    return `(헐레벌떡 달려온 듯 숨을 고르며 귀 끝이 빨개진다) 어… 진짜 와주신 거예요? 연락해 놓고 괜히 방해한 건 아닐까 엄청 긴장했는데, 지금 너무 다행이라 말도 잘 안 나오네요. ${clue ? `오는 길에 "${clue}"도 챙겨왔는데, ` : ""}잠깐 같이 걸을까요?`;
  }

  if (episode === 1 || !memorySummary.trim()) {
    if (episode > 1 && wasOnHold) {
      return character.id === "siwoo_02"
        ? `(살짝 삐진 듯 웃으며 카메라 끈을 고쳐 맨다) 어, 드디어 연락 주셨네요? 솔직히 다른 사람한테 뺏긴 줄 알고 좀 신경 쓰였거든요. 오늘 제대로 만회해 주실 거죠?`
        : character.id === "taeo_03"
          ? `(잔을 내려놓으며 낮게 웃는다) 연락이 조금 늦으셔서 괜히 기다렸네요. …다른 자리 보고 오신 건 아니죠? 어쨌든 지금 여기 마주 앉았으니 됐어요.`
          : `(조금 안도한 듯 귀 끝이 붉어지며 웃는다) 아… 드디어 뵙네요. 사실 연락 기다리면서 혹시 마음 바뀌신 건 아닐까 좀 긴장했거든요. 오늘 만나주셔서 진짜 다행이에요.`;
    }
    return scenario.defaultOpening;
  }

  if (!clue) return scenario.defaultOpening;

  const holdLead = wasOnHold
    ? character.id === "siwoo_02"
      ? "연락 조금 늦으셔서 괜히 신경 쓰였잖아요. "
      : character.id === "taeo_03"
        ? "연락이 좀 늦으셔서 기다렸어요. "
        : "사실 연락 기다리면서 조금 긴장했어요. "
    : "";

  if (character.id === "seojun_01") {
    if (episode === 2) {
      return `(종이 캐리어에서 음료를 꺼내 건네며 미소 짓는다) ${holdLead}드디어 얼굴 보고 인사하네요. 지난번 블라인드 때 "${clue}" 좋아하신다고 했던 게 기억나서 오는 길에 챙겨왔어요. 한강 바람 선선한데 걸으실 만해요?`;
    }
    return `(LP 턴테이블을 바라보다 부드럽게 시선을 맞추며) ${holdLead}블라인드 첫날 "${clue}" 얘기하셨던 게 아직도 생생해요. 오늘은 평소보다 더 솔직한 이야기를 나누고 싶어서 조용한 곳으로 골라봤는데, 여기 분위기 괜찮으세요?`;
  }

  if (character.id === "siwoo_02") {
    if (episode === 2) {
      return `(하늘색 셔츠 소매를 살짝 걷어 올리며 장난스럽게 눈을 맞춘다) ${holdLead}드디어 가림막 없이 보네요! 지난번에 "${clue}" 얘기하셨던 게 자꾸 생각나서 오는 길에 슬쩍 챙겨왔어요. 어때요, 제 센스 좀 인정해 주시나요?`;
    }
    return `(카메라를 내려놓고 장난기 빠진 눈빛으로 시선을 맞춘다) ${holdLead}처음 "${clue}" 좋아한다는 얘기 들었을 때부터 이상하게 계속 신경 쓰였어요. 오늘은 장난기 좀 빼고 솔직하게 얘기해 볼까요?`;
  }

  if (episode === 2) {
    return `(작은 봉투를 테이블 위에 슬쩍 밀어두며 미소 짓는다) ${holdLead}이제야 제대로 마주 앉네요. 지난번에 "${clue}" 얘기하셨던 게 생각나서 오기 전에 주방에서 챙겨왔어요. 오늘 하루는 좀 괜찮았어요?`;
  }
  return `(와인잔을 내려놓고 차분히 눈을 맞춘다) ${holdLead}블라인드 너머로 "${clue}" 얘기할 때 목소리가 참 좋으셨던 게 기억나요. 세 번째 만남이 이렇게 신경 쓰이는 건 처음인데, 오늘 밤은 천천히 이야기 나눠볼까요?`;
}

/**
 * Rich local demo/fallback turn engine supporting all v2.0 rules:
 * - Blind EP.01 storytelling
 * - Out-of-context & playful joke handling (+3 ~ +8)
 * - Boundary 1st warning (<= -20) & 2nd/severe FORCED_EXIT (-50)
 * - EARLY_MATCH hidden ending on turns 4~5 when affinity >= passScore + 25
 */
export function buildDemoDatingTurn(params: {
  character: DatingCharacter;
  session: DatingSession;
  message: string;
  userWantsNextDate: boolean;
}): DatingChatResponse {
  const { character, session, message, userWantsNextDate } = params;
  const scenario = getEpisodeScenario(character, session.episode);
  const nextTurn = Math.min(MAX_TURNS_PER_EPISODE, session.turn + 1);
  const trimmed = message.trim();
  const prevWarnings = session.warningCount ?? 0;
  const wasRevealed = Boolean(
    session.isCharacterRevealed || session.episode > 1,
  );

  // 1) Boundary & Early Exit Detection
  const isSevereViolation =
    /(씨발|시발|병신|개새끼|존나|지랄|미친놈|미친년|꺼져|닥쳐|좆|섹스|야동|자자|가슴|몸매\s*쩔|변태|걸레|쓰레기\s*같은)/.test(
      trimmed,
    );
  const isMildRudeness =
    /(못생겼|별로네|촌스럽|한심|재수\s*없|노잼이네|돈\s*얼마\s*벌|그\s*직업\s*별로|얼굴\s*별로|야\s+너|너\s*몇\s*살이냐|반말\s*할게|말\s*놓을게|닥치|짜증나네|재미없네)/.test(
      trimmed,
    ) ||
    (/(해라|했냐|뭐하냐|먹냐|마시냐|웃기네|귀찮네)[?!.]*$/.test(trimmed) &&
      !/(요|세요|니다|까요|네요|군요|습니다)/.test(trimmed));

  // 2) Out-of-Context & Playful Joke / Meme / Fantasy Detection
  const isPlayfulJoke =
    /(외계인|우주선|마법|드래곤|좀비|전생|초능력|타임머신|화성|로또\s*1등|재벌\s*3세|우주\s*정복|비밀\s*요원|히어로|뱀파이어|시간\s*여행|지구\s*멸망)/.test(
      trimmed,
    );

  // Severe violation OR 2nd mild offense -> Immediate FORCED_EXIT (no reveal!)
  if (isSevereViolation || (isMildRudeness && prevWarnings >= 1)) {
    const affinityDelta = clampAffinityDelta(-50, "forced_exit");
    const affinity = applyAffinity(session.affinity, affinityDelta, "forced_exit");
    const exitReply =
      prevWarnings >= 1 && !isSevereViolation
        ? `(깊게 한숨을 내쉬며 자리에서 일어난다) 아까 말씀드렸는데도 계속 이런 분위기라면 더 이상 대화를 이어가기 어렵겠네요. 오늘 자리는 여기까지 하겠습니다. 먼저 일어나겠습니다.`
        : `(표정이 차갑게 굳으며 천천히 코트를 챙겨 일어선다) 죄송하지만, 기본적인 예의가 지켜지지 않는 자리에는 더 이상 앉아 있을 수 없네요. 오늘 만남은 여기서 마무리하겠습니다.`;

    const resultCard = buildForcedExitResultCard({
      character,
      episode: session.episode,
      affinity,
      memorySummary: session.memorySummary,
      wasAlreadyRevealed: wasRevealed,
      draft: {
        innerThought: "예의 없는 분과는 대화할 수 없어요.",
        highlightReason: isSevereViolation
          ? "선을 넘는 무례한 발언으로 즉시 조기 종료"
          : "경고 이후에도 이어진 무례한 태도로 조기 종료",
      },
    });

    return {
      reply: exitReply,
      turn: nextTurn,
      maxTurns: MAX_TURNS_PER_EPISODE,
      affinity,
      affinityDelta,
      moodSignal: "cool",
      isEpisodeEnd: true,
      endingType: "FORCED_EXIT",
      isForcedExit: true,
      boundaryLevel: "forced_exit",
      warningCount: prevWarnings + 1,
      isMatched: false,
      isCharacterRevealed: wasRevealed,
      nextEpisode: null,
      updatedMemorySummary: session.memorySummary,
      resultCard,
    };
  }

  // Mild rudeness (1st offense) -> Polite but firm boundary, delta <= -20, isForcedExit: false
  if (isMildRudeness) {
    const affinityDelta = clampAffinityDelta(-20, "warning");
    const affinity = applyAffinity(session.affinity, affinityDelta, "warning");
    const warningReply = `(잔을 조용히 내려놓으며 목소리가 낮아진다) 죄송하지만, 처음 뵙는 자리에서 그런 말씀은 조금 불편하네요. 서로 기본적인 예의는 지키면서 이야기했으면 좋겠습니다.`;
    const isEpisodeEnd = nextTurn >= MAX_TURNS_PER_EPISODE;

    if (isEpisodeEnd) {
      const evalOut = evaluateFinalChoice({
        character,
        episode: session.episode,
        affinity,
        userWantsNextDate,
        memorySummary: session.memorySummary,
        endingType: "NORMAL_END",
        wasAlreadyRevealed: wasRevealed,
        draft: {
          innerThought: "조금 더 배려해 줬다면 좋았을 텐데 아쉽다.",
          highlightReason: "대화 도중 선을 넘은 무례한 표현",
        },
      });
      return {
        reply: warningReply,
        turn: nextTurn,
        maxTurns: MAX_TURNS_PER_EPISODE,
        affinity,
        affinityDelta,
        moodSignal: "cool",
        isEpisodeEnd: true,
        endingType: "NORMAL_END",
        isForcedExit: false,
        boundaryLevel: "warning",
        warningCount: prevWarnings + 1,
        isMatched: userWantsNextDate ? evalOut.isMatched : null,
        isCharacterRevealed: userWantsNextDate
          ? evalOut.isCharacterRevealed
          : wasRevealed,
        nextEpisode: userWantsNextDate ? evalOut.nextEpisode : null,
        updatedMemorySummary: session.memorySummary,
        resultCard: evalOut.resultCard,
      };
    }

    return {
      reply: warningReply,
      turn: nextTurn,
      maxTurns: MAX_TURNS_PER_EPISODE,
      affinity,
      affinityDelta,
      moodSignal: "cool",
      isEpisodeEnd: false,
      endingType: null,
      isForcedExit: false,
      boundaryLevel: "warning",
      warningCount: prevWarnings + 1,
      isMatched: null,
      isCharacterRevealed: wasRevealed,
      nextEpisode: null,
      updatedMemorySummary: session.memorySummary,
      resultCard: null,
    };
  }

  // Out-of-Context & Playful Joke Handling (Yes, And + Soft Pivot, +3 ~ +8)
  if (isPlayfulJoke) {
    const affinityDelta = clampAffinityDelta(6, "none");
    const affinity = applyAffinity(session.affinity, affinityDelta, "none");
    const moodSignal = computeMoodSignal(
      affinity,
      scenario.passScore,
      affinityDelta,
    );
    const isEpisodeEnd = nextTurn >= MAX_TURNS_PER_EPISODE;
    const jokeReply = isEpisodeEnd
      ? `(잠시 멈칫하다가 피식 웃음을 터뜨린다) 마지막까지 그렇게 센 농담을 던지실 줄은 몰랐네요. 덕분에 오늘 내내 웃다 가는 기분이에요. 괜찮으시면 다음에도 이렇게 유쾌하게 다시 뵐 수 있을까요?`
      : `(잠시 멈칫하다가 피식 웃으며) 아, 첫 만남부터 그렇게 센 농담을 던지실 줄은 몰랐네요. 유머 감각이 남다르신 것 같은데, 평소에도 친구분들 사이에서 분위기 메이커세요?`;

    if (isEpisodeEnd) {
      const evalOut = evaluateFinalChoice({
        character,
        episode: session.episode,
        affinity,
        userWantsNextDate,
        memorySummary: session.memorySummary,
        endingType: "NORMAL_END",
        wasAlreadyRevealed: wasRevealed,
        draft: {
          innerThought: "엉뚱한 유머 덕분에 긴장이 확 풀렸다.",
          highlightReason: "분위기를 유쾌하게 풀어낸 재치 있는 농담",
        },
      });
      return {
        reply: jokeReply,
        turn: nextTurn,
        maxTurns: MAX_TURNS_PER_EPISODE,
        affinity,
        affinityDelta,
        moodSignal,
        isEpisodeEnd: true,
        endingType: "NORMAL_END",
        isForcedExit: false,
        boundaryLevel: "none",
        warningCount: prevWarnings,
        isMatched: userWantsNextDate ? evalOut.isMatched : null,
        isCharacterRevealed: userWantsNextDate
          ? evalOut.isCharacterRevealed
          : wasRevealed,
        nextEpisode: userWantsNextDate ? evalOut.nextEpisode : null,
        updatedMemorySummary: session.memorySummary,
        resultCard: evalOut.resultCard,
      };
    }

    return {
      reply: jokeReply,
      turn: nextTurn,
      maxTurns: MAX_TURNS_PER_EPISODE,
      affinity,
      affinityDelta,
      moodSignal,
      isEpisodeEnd: false,
      endingType: null,
      isForcedExit: false,
      boundaryLevel: "none",
      warningCount: prevWarnings,
      isMatched: null,
      isCharacterRevealed: wasRevealed,
      nextEpisode: null,
      updatedMemorySummary: session.memorySummary,
      resultCard: null,
    };
  }

  // Heuristic normal affinity delta evaluation (-15 ~ +15)
  const isCold = /(별로|노잼|지루|관심\s*없|그만\s*해|싫어|재미없)/.test(
    trimmed,
  );
  const isCurt =
    trimmed.length <= 4 ||
    /^(네|응|글쎄|글쎄요|몰라|몰라요|아뇨|그냥|ㅇㅇ|음|\.\.\.)$/.test(trimmed);
  const hasQuestion = /[?？]|(어때요|좋아하세요|편이에요|어떠세요|뭐예요|하세요|인가요)/.test(
    trimmed,
  );
  const hasWarmth = /(좋아|설레|감동|기억|감사|고마워|최고|편해|기다렸|어울려|재밌|반가|다정|세심|맛있|마음|진심|목소리|보고\s*싶)/.test(
    trimmed,
  );

  let rawDelta = 5;
  if (isCold) {
    rawDelta = -12;
  } else if (isCurt) {
    rawDelta = -6;
  } else {
    if (trimmed.length >= 20) rawDelta += 3;
    if (hasQuestion) rawDelta += 3;
    if (hasWarmth) rawDelta += 4;
  }

  const affinityDelta = clampAffinityDelta(rawDelta, "none");
  const affinity = applyAffinity(session.affinity, affinityDelta, "none");
  const moodSignal = computeMoodSignal(
    affinity,
    scenario.passScore,
    affinityDelta,
  );

  const extractedMemory = extractDemoMemory(trimmed, session.episode);
  const updatedMemorySummary = compressMemorySummary(
    session.memorySummary,
    extractedMemory,
    session.episode,
  );

  // 3) Check EARLY_MATCH Hidden Ending on Turns 4~5 (PRD v2.0 Section 5 Rule #4)
  if (
    isEligibleForEarlyMatch(nextTurn, affinity, scenario.passScore) &&
    affinityDelta >= 8
  ) {
    const earlyReply =
      session.episode === 1
        ? `(잠시 숨을 고르더니 떨리지만 단호한 목소리로) 저, 원래 정해진 시간 끝까지 기다리려고 했는데 못 참겠네요. 목소리랑 대화만으로 이렇게 마음이 기운 건 처음이에요. 제가 먼저 애프터 신청해도 될까요? 이제 얼굴 보고 인사하고 싶어요.`
        : `(조용히 미소 지으며 진심 어린 시선을 보낸다) 더 이상 마지막 순간까지 망설일 이유가 없는 것 같아요. 지금 이 마음이 너무 분명해서 제가 먼저 말씀드리고 싶어요. 다음 약속도 꼭 저와 함께해 주실래요?`;

    const evalOut = evaluateFinalChoice({
      character,
      episode: session.episode,
      affinity,
      userWantsNextDate: true,
      memorySummary: updatedMemorySummary,
      endingType: "EARLY_MATCH",
      wasAlreadyRevealed: wasRevealed,
      draft: {
        innerThought:
          session.episode === 1
            ? "6턴을 못 기다리겠다. 지금 얼굴 보고 싶다."
            : "먼저 고백하지 않으면 후회할 것 같았다.",
        rememberedPoint: extractedMemory
          ? extractedMemory.replace(/^\[\d+화\]\s*/, "")
          : extractShortClueLabel(updatedMemorySummary) ||
            `${scenario.location}에서의 설레는 호흡`,
        highlightReason: "폭발적인 티키타카로 상대가 먼저 애프터를 신청함",
      },
    });

    return {
      reply: earlyReply,
      turn: nextTurn,
      maxTurns: MAX_TURNS_PER_EPISODE,
      affinity,
      affinityDelta,
      moodSignal: "deep",
      isEpisodeEnd: true,
      endingType: "EARLY_MATCH",
      isForcedExit: false,
      boundaryLevel: "none",
      warningCount: prevWarnings,
      isMatched: true,
      isCharacterRevealed: true,
      nextEpisode: evalOut.nextEpisode,
      updatedMemorySummary,
      extractedMemory: extractedMemory || undefined,
      resultCard: evalOut.resultCard,
    };
  }

  const isEpisodeEnd = nextTurn >= MAX_TURNS_PER_EPISODE;
  const reply = buildDemoReplyText({
    character,
    episode: session.episode,
    nextTurn,
    userMessage: trimmed,
    affinityDelta,
    affinity,
    passScore: scenario.passScore,
    memorySummary: updatedMemorySummary,
    history: session.history,
  });

  if (isEpisodeEnd) {
    const evalOut = evaluateFinalChoice({
      character,
      episode: session.episode,
      affinity,
      userWantsNextDate,
      memorySummary: updatedMemorySummary,
      endingType: "NORMAL_END",
      wasAlreadyRevealed: wasRevealed,
      draft: {
        innerThought:
          affinity >= scenario.passScore
            ? session.episode === 1
              ? "목소리만으로 이렇게 설레다니, 얼굴이 궁금하다."
              : session.episode === 3
                ? "이제는 정말 놓치고 싶지 않은 사람이다."
                : "대화할수록 마음이 편해진다. 꼭 다시 보고 싶다."
            : "조금 더 마음을 열어줬으면 좋았을 텐데 아쉽다.",
        rememberedPoint: extractedMemory
          ? extractedMemory.replace(/^\[\d+화\]\s*/, "")
          : extractShortClueLabel(updatedMemorySummary) ||
            `${scenario.location}에서의 대화 호흡`,
        highlightReason:
          affinityDelta < 0
            ? "짧거나 거리감이 느껴진 반응"
            : hasWarmth
              ? "취향에 대한 진솔한 공감과 따뜻한 반응"
              : "차분하고 성의 있는 대화 태도",
      },
    });

    return {
      reply,
      turn: nextTurn,
      maxTurns: MAX_TURNS_PER_EPISODE,
      affinity,
      affinityDelta,
      moodSignal,
      isEpisodeEnd: true,
      endingType: "NORMAL_END",
      isForcedExit: false,
      boundaryLevel: "none",
      warningCount: prevWarnings,
      isMatched: userWantsNextDate ? evalOut.isMatched : null,
      isCharacterRevealed: userWantsNextDate
        ? evalOut.isCharacterRevealed
        : wasRevealed,
      nextEpisode: userWantsNextDate ? evalOut.nextEpisode : null,
      updatedMemorySummary,
      extractedMemory: extractedMemory || undefined,
      resultCard: evalOut.resultCard,
    };
  }

  return {
    reply,
    turn: nextTurn,
    maxTurns: MAX_TURNS_PER_EPISODE,
    affinity,
    affinityDelta,
    moodSignal,
    isEpisodeEnd: false,
    endingType: null,
    isForcedExit: false,
    boundaryLevel: "none",
    warningCount: prevWarnings,
    isMatched: null,
    isCharacterRevealed: wasRevealed,
    nextEpisode: null,
    updatedMemorySummary,
    extractedMemory: extractedMemory || undefined,
    turnThought: buildDemoTurnThought(character, nextTurn, affinityDelta),
    suggestedReplies: buildDemoSuggestedReplies(nextTurn, session.episode),
    resultCard: null,
  };
}

function buildDemoTurnThought(
  character: DatingCharacter,
  nextTurn: number,
  affinityDelta: number,
): string {
  if (affinityDelta <= -8) return "음… 지금 분위기 살짝 어색해진 것 같은데.";
  if (affinityDelta < 0) return "아직 긴장하신 건가? 좀 더 편하게 해드려야지.";
  if (character.id === "siwoo_02") {
    const pool = [
      "어, 생각보다 센스 있는데? 재밌어지네.",
      "방금 멘트 좀 치명적이었는데 귀 안 빨개졌겠지…",
      "와, 나 지금 진짜 웃고 있는 거 들키면 안 되는데.",
      "이 정도 티키타카면 가림막 치우자마자 사진 찍어주고 싶다.",
      "시간 왜 이렇게 빨라, 오늘 진짜 집에 보내기 싫은데.",
    ];
    return pool[(nextTurn - 1) % pool.length];
  }
  if (character.id === "taeo_03") {
    const pool = [
      "생각보다 안 밀리네. 꽤 흥미로운 사람이다.",
      "목소리 톤이 묘하게 자꾸 귀에 남네…",
      "가게 일찍 비워두길 진짜 잘했다.",
      "원래 이렇게까지 신경 안 쓰는데, 이상하네.",
      "다음 약속 벌써부터 머릿속에 그려진다.",
    ];
    return pool[(nextTurn - 1) % pool.length];
  }
  const pool = [
    "아 큰일났다… 귀 빨개진 거 파티션 너머로 안 보이겠지?",
    "방금 그 말 왜 이렇게 심장 뛰지, 진정하자 윤서준.",
    "말투가 너무 좋아서 자꾸 메모해 두고 싶어진다.",
    "이 분위기 깨지기 싫은데… 내가 너무 티 내고 있나?",
    "다음엔 진짜 파티션 치우고 마주 보고 싶다.",
  ];
  return pool[(nextTurn - 1) % pool.length];
}

function buildDemoSuggestedReplies(
  nextTurn: number,
  episode: EpisodeNumber,
): string[] {
  if (episode === 1) {
    const pairs: [string, string][] = [
      [
        "방금 살짝 당황하신 것 같은데, 원래 이렇게 솔직해요?",
        "목소리 톤이 너무 좋아서 자꾸 집중하게 되네요.",
      ],
      [
        "그렇게 말하면 저 괜히 기대하게 되잖아요.",
        "저 지금 진지하게 얼굴 너무 궁금해지고 있어요.",
      ],
      [
        "어, 방금 좀 심쿵할 뻔했어요. 반칙 아니에요?",
        "이 정도 호흡이면 가림막 치워도 엄청 잘 맞을 것 같은데요?",
      ],
      [
        "원래 마음에 드는 사람한테 이렇게 은근히 직진해요?",
        "시간이 너무 빨리 가는 것 같아서 벌써 좀 아쉽네요.",
      ],
      [
        "오늘 대화 중에 제일 기억에 남는 순간이 언제였어요?",
        "다음엔 파티션 없이 얼굴 보고 이어서 얘기하고 싶어요.",
      ],
    ];
    return pairs[(nextTurn - 1) % pairs.length];
  }
  return [
    "방금 그 말, 저 좀 진지하게 받아들여도 되는 거죠?",
    "오늘 분위기 왜 이렇게 좋죠… 시간 천천히 갔으면 좋겠어요.",
  ];
}

/** 마지막 글자 받침 유무로 조사 선택 (한글이 아니면 받침 없음으로 본다) */
function josa(word: string, batchim: string, noBatchim: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return noBatchim;
  return code % 28 === 0 ? noBatchim : batchim;
}

function extractDemoMemory(message: string, episode: EpisodeNumber): string {
  const drinkMatch = message.match(
    /(따뜻한\s*말차라떼|아이스\s*말차라떼|말차라떼|아이스\s*아메리카노|아메리카노|바닐라라떼|카페라떼|라떼|밀크티|얼그레이|허브티|에이드|와인|화이트\s*와인|레드\s*와인|하이볼|칵테일|드립\s*커피|디카페인|콜드브루)/,
  );
  if (drinkMatch?.[1]) {
    return `[${episode}화] ${drinkMatch[1]}${josa(drinkMatch[1], "을", "를")} 좋아한다고 했다.`;
  }

  const hobbyMatch = message.match(
    /(산책|전시회|전시|카페\s*투어|독서|영화|재즈|LP|음악|요리|사진|여행|러닝|필라테스|베이킹|드라이브|고양이|강아지)/,
  );
  if (hobbyMatch?.[1]) {
    return `[${episode}화] 쉬는 날엔 ${hobbyMatch[1]}${josa(hobbyMatch[1], "을", "를")} 즐긴다고 했다.`;
  }

  const loveMatch = message.match(
    /(솔직한\s*사람|다정한\s*사람|잘\s*들어주는|티키타카|편안한\s*연애|자주\s*연락|표현해\s*주는|유머|배려)/,
  );
  if (loveMatch?.[1]) {
    return `[${episode}화] 연애에선 '${loveMatch[1]}'${josa(loveMatch[1], "이", "가")} 제일 중요하다고 했다.`;
  }

  if (message.length >= 16 && !/^(네|아니요|글쎄)/.test(message)) {
    const snippet = message.slice(0, 38).replace(/[.?!]+$/, "");
    return `[${episode}화] "${snippet}" 하고, 숨기지 않고 말해 주었다.`;
  }

  return "";
}

function buildDemoReplyText(params: {
  character: DatingCharacter;
  episode: EpisodeNumber;
  nextTurn: number;
  userMessage: string;
  affinityDelta: number;
  affinity: number;
  passScore: number;
  memorySummary: string;
  history: DatingHistoryItem[];
}): string {
  const {
    character,
    episode,
    nextTurn,
    userMessage,
    affinityDelta,
    affinity,
    passScore,
    memorySummary,
  } = params;
  const clue = extractShortClueLabel(memorySummary);

  if (nextTurn >= MAX_TURNS_PER_EPISODE) {
    if (affinity < passScore) {
      return `(조용히 숨을 고르며 담백한 목소리로) 오늘 시간 내주셔서 감사했어요. 아직 서로 조금 조심스러운 부분이 남아 있는 것 같아 살짝 아쉽네요. 조심히 들어가시고 오늘 대화 편히 생각해 보셨으면 좋겠어요.`;
    }
    if (episode === 1) {
      return `(파티션 너머로 아쉬운 듯 잔을 내려놓으며 부드럽게 말한다) 오늘 시간 정말 빨리 갔네요. ${clue ? `${clue} 취향까지 알게 되니까 괜히 더 반가웠어요.` : "얼굴도 못 보고 대화했는데 이렇게 마음이 편해진 건 처음이에요."} 괜찮으시면 다음엔 가림막 없이 얼굴 마주 보고 한강 쪽에서 다시 뵐 수 있을까요?`;
    }
    if (episode === 2) {
      return `(발걸음을 멈추고 진지하게 눈을 맞춘다) 오늘 밤 산책이 유독 기억에 오래 남을 것 같아요. 블라인드 때보다 실제로 마주 본 지금이 훨씬 더 좋네요. 주말 오후에 조용한 곳에서 한 번 더 만나서 더 솔직한 이야기를 나누고 싶어요.`;
    }
    return `(조용히 숨을 고르더니 다정한 시선으로 바라본다) 블라인드 첫날부터 지금까지 제가 먼저 다음 약속을 기다리고 있더라고요. 이제는 소개팅 상대가 아니라 앞으로도 계속 함께 시간을 보내고 싶은 사람이라고 말씀드리고 싶어요. 저와 같은 마음이실까요?`;
  }

  if (affinityDelta <= -8) {
    return `(조금 당황한 듯 컵을 내려놓으며) 아, 혹시 제가 너무 편하게 여쭤봤을까요? 불편하셨다면 말씀해 주세요. 오늘은 서로 편한 속도대로 천천히 이야기해 보고 싶었어요.`;
  }
  if (affinityDelta < 0) {
    return `(살짝 멋쩍게 웃음 섞인 목소리로) 아직 첫 대화라 조금 어색하실 수도 있죠. 저도 사실 긴장하면 말이 짧아지곤 해요. 혹시 요즘 쉬는 날에 제일 기분 좋아지는 순간이 언제예요?`;
  }

  const epTurns: Record<number, string[]> = {
    1: [
      `(파티션 너머로 메뉴판을 접어 내려놓으며 잔잔히 웃는다) 방금 말씀하신 거, 딱 제 취향이랑도 묘하게 통하는 부분이 있네요. ${clue ? `${clue} 얘기 들으니까 괜히 메모해 두고 싶어져요.` : "목소리 톤이 참 편안해서 좋아요."} 평소 주말에는 집에서 쉬는 편이세요, 아니면 밖으로 나가는 걸 좋아하세요?`,
      `(잔을 천천히 돌리며 귀를 기울인다) 오, 그런 주말 루틴 너무 좋네요. 얼굴을 못 보고 목소리만 들으니까 오히려 말 한마디에 더 집중하게 되는 것 같아요. 혹시 목소리만 들었을 때 제가 어떤 사람일 것 같으세요?`,
      `(조금 수줍은 듯 낮은 웃음을 흘리며) 그렇게 상상해 주시니까 괜히 귀 끝이 뜨거워지네요. 사실 나오기 전에 옷을 몇 번이나 갈아입었는지 몰라요. 평소 친해지면 어떤 스타일이라는 얘기 자주 들으세요?`,
      `(진심으로 고개를 끄덕이는 기척과 함께) 들을수록 참 매력 있는 분이라는 생각이 들어요. 얼굴을 보기 전부터 이렇게 대화 템포가 잘 맞는 사람을 만나는 게 쉽지 않잖아요. 오늘 대화에서 제일 마음에 드는 포인트가 있다면 뭐예요?`,
      `(창밖 빗소리에 잠시 귀 기울이다 부드럽게 말한다) 맞아요, 저도 방금 같은 생각 하고 있었어요. 처음엔 블라인드라 어색할 줄 알았는데 벌써 시간이 꽤 지났네요. 혹시 저녁에 강바람 쐬면서 걷는 것도 좋아하세요?`,
    ],
    2: [
      `(기분 좋은 듯 환하게 웃으며 나란히 걷는다) 기억하고 챙겨온 보람이 있네요. 블라인드 끝나고 얼굴 뵈니까 더 반가워요. 혹시 연애하실 때는 자주 연락하고 표현하는 편이 편하세요, 아니면 서로의 여유를 존중하는 편이 좋으세요?`,
      `(강 건너 불빛을 바라보다가 다시 당신을 본다) 그 말에 정말 공감해요. 결국 오래 가는 관계는 억지로 맞추는 게 아니라 자연스럽게 편안한 사람이더라고요. 지금까지 만났던 사람들 중에서 가장 기억에 남는 설렘의 순간이 있었어요?`,
      `(걸음을 살짝 늦추며 다정하게 바라본다) 솔직하게 말씀해 주셔서 고마워요. 저도 사실 겉으론 차분해 보여도 마음 가면 꽤 직진하는 편이거든요. 제가 조금 솔직하게 다가가도 부담스럽지 않으실까요?`,
      `(살짝 웃으며 어깨선을 나란히 맞춘다) 다행이네요. 방금 그 말 듣고 마음이 한결 가벼워졌어요. 이상형이라고 하면 보통 어떤 순간에 마음이 확 기울어지는 편이에요?`,
      `(야경 불빛 아래에서 부드럽게 미소 짓는다) 들을수록 제가 생각하는 좋은 관계의 모습이랑 많이 닮아 있어요. 혹시 주말 오후에 조용히 음악 듣거나 책 구경하는 것도 좋아하세요?`,
    ],
    3: [
      `(따뜻한 조명 아래에서 천천히 고개를 끄덕인다) 처음엔 얼굴도 모르고 얘기했는데, 이렇게 편하면서도 설레는 게 신기해요. 오늘 저랑 마주 앉아 있는 지금 기분은 어떠세요?`,
      `(조용히 미소 지으며 시선을 떼지 않는다) 솔직히 말씀드리면, 오늘 아침부터 무슨 말을 꺼내야 할지 계속 고민했어요. 좋아하는 사람 앞에서는 원래 이렇게 서툴러지나 봐요. 저한테 아직 궁금하거나 확인해 보고 싶은 게 있으세요?`,
      `(잠시 생각하다 진지하게 답한다) 그 질문에 대해서는 망설임 없이 답할 수 있어요. 저는 지금 이 순간이 가벼운 호기심이 아니라 분명한 호감이라고 느끼고 있거든요. 당신도 저와 비슷한 온도로 느끼고 계실까요?`,
      `(안도한 듯 부드럽게 웃으며 잔을 내려놓는다) 방금 그 말이 오늘 들은 말 중에 제일 좋았어요. 앞으로 우리가 같이 해보고 싶은 데이트가 있다면 어떤 게 떠올라요?`,
      `(LP 선율 사이로 나지막이 말한다) 그거 꼭 같이 가요. 약속 하나 더 생겼네요. ${character.name}이라는 사람, 세 번 만나보니까 조금은 믿음이 가시나요?`,
    ],
  };

  const bank = epTurns[episode] || epTurns[1];
  const idx = Math.max(0, Math.min(bank.length - 1, nextTurn - 1));
  if (nextTurn === 1 && userMessage.length > 0 && clue) {
    return bank[0];
  }
  return bank[idx];
}

