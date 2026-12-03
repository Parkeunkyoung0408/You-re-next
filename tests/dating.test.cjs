const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const Module = require("node:module");

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...args) {
  return originalResolve.call(
    this,
    name.startsWith("@/") ? path.join(__dirname, "..", name.slice(2)) : name,
    parent,
    ...args,
  );
};

require.extensions[".ts"] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );

const {
  DATING_CHARACTERS,
  getCharacterById,
  getEpisodeScenario,
} = require("../lib/dating/characters.ts");
const {
  applyAffinity,
  buildDatingSystemPrompt,
  buildDemoDatingTurn,
  buildPersonalizedOpeningFallback,
  clampAffinityDelta,
  clampInnerThought,
  compressMemorySummary,
  evaluateFinalChoice,
  evaluateSeasonFinalChoice,
  getEarlyMatchThreshold,
  hasFinishedEpisode1,
  isSelectableForSeasonFinal,
  parseDatingReply,
  pickRivalTemptationPing,
} = require("../lib/dating/engine.ts");
const {
  createEpisodeSession,
  createInitialDatingStore,
} = require("../lib/dating/storage.ts");
const {
  MAX_INNER_THOUGHT_LENGTH,
  MAX_TURNS_PER_EPISODE,
  MAX_USER_MESSAGE_LENGTH,
} = require("../lib/dating/types.ts");
const { POST: datingChatPost } = require("../app/api/dating/chat/route.ts");
const { POST: datingOpeningPost } = require("../app/api/dating/opening/route.ts");
const { POST: datingNovelPost } = require("../app/api/dating/novel/route.ts");
const {
  buildDatingNovelPrompt,
  exportDatingNovelHtml,
} = require("../lib/dating/novelBook.ts");
const {
  apiError,
  generateContentWithRetry,
} = require("../lib/aiServer.ts");

function makePost(url, body) {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      host: "localhost:3000",
      origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

test("PRD v2.0 4.1/4.2: Yoon Seojun blind hints, silhouette, reveal greeting & 1~3 cutlines match spec", () => {
  const seojun = getCharacterById("seojun_01");
  assert.ok(seojun);
  assert.equal(seojun.name, "윤서준");
  assert.equal(seojun.age, 29);
  assert.equal(seojun.job, "공간 건축 디자이너");
  assert.equal(seojun.sensoryHints.length, 3);
  assert.ok(seojun.silhouetteLabel.includes("니트"));
  assert.ok(seojun.revealGreeting.includes("드디어 얼굴"));
  assert.equal(seojun.episodes.length, 3);
  assert.equal(seojun.episodes[0].stageTag, "블라인드");
  assert.equal(seojun.episodes[1].stageTag, "대면 공개");
  assert.equal(seojun.episodes[2].stageTag, "대면 심화");
  assert.equal(seojun.episodes[0].passScore, 60);
  assert.equal(seojun.episodes[1].passScore, 75);
  assert.equal(seojun.episodes[2].passScore, 85);
  assert.equal(getEarlyMatchThreshold(60), 85);
  assert.ok(DATING_CHARACTERS.length >= 2);
});

test("PRD v2.0 7.2: Prefix caching keeps static persona/guardrails before dynamic session variables", () => {
  const seojun = getCharacterById("seojun_01");
  const promptTurn1 = buildDatingSystemPrompt({
    character: seojun,
    episode: 1,
    nextTurn: 1,
    currentAffinity: 50,
    memorySummary: "",
    warningCount: 0,
    isCharacterRevealed: false,
  });
  const promptTurn6 = buildDatingSystemPrompt({
    character: seojun,
    episode: 1,
    nextTurn: 6,
    currentAffinity: 68,
    memorySummary: "[1화] 따뜻한 말차라떼를 좋아함.",
    warningCount: 0,
    isCharacterRevealed: false,
  });

  const dynIdx = promptTurn1.indexOf("[현재 세션 동적 상태]");
  assert.ok(dynIdx > 200);
  // Static prefix must be byte-for-byte identical across turns for Gemini prefix caching!
  assert.equal(promptTurn1.slice(0, dynIdx), promptTurn6.slice(0, dynIdx));
  assert.ok(promptTurn1.includes("블라인드 연출 규칙"));
  assert.ok(promptTurn1.includes("Out-of-Context & Joke Handling"));
  assert.ok(promptTurn1.includes("Boundary & Early Exit Rules"));
  assert.ok(promptTurn1.includes("EARLY_MATCH"));
  assert.ok(promptTurn6.includes("6턴 엔딩 유도 지시어"));
  assert.ok(promptTurn6.includes("[1화] 따뜻한 말차라떼를 좋아함."));
});

test("PRD v2.0 7.2: 150-character message limit rejects token bombs with HTTP 400", async () => {
  const seojun = getCharacterById("seojun_01");
  const session = createEpisodeSession({
    characterId: seojun.id,
    episode: 1,
    openingText: getEpisodeScenario(seojun, 1).defaultOpening,
  });
  const tooLong = "가".repeat(MAX_USER_MESSAGE_LENGTH + 1);
  const res = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      message: tooLong,
      demoMode: true,
      session,
    }),
  );
  assert.equal(res.status, 400);
});

test("FR-03: Affinity delta clamps properly across normal, warning, and forced_exit levels", () => {
  assert.equal(clampAffinityDelta(40, "none"), 15);
  assert.equal(clampAffinityDelta(-30, "none"), -15);
  assert.equal(clampAffinityDelta(-10, "warning"), -20);
  assert.equal(clampAffinityDelta(-25, "warning"), -25);
  assert.equal(clampAffinityDelta(-10, "forced_exit"), -50);
  assert.equal(applyAffinity(95, 15, "none"), 100);
  assert.equal(applyAffinity(30, -50, "forced_exit"), 0);
});

test("FR-04/05: Memory compression stays concise and carries over into EP.02 opening", () => {
  const seojun = getCharacterById("seojun_01");
  let summary = "";
  summary = compressMemorySummary(summary, "따뜻한 말차라떼를 좋아함.", 1);
  summary = compressMemorySummary(summary, "비 오는 날 차분한 카페 선호.", 1);
  assert.ok(summary.includes("따뜻한 말차라떼"));
  assert.ok(summary.length <= 340);

  const ep2Opening = buildPersonalizedOpeningFallback(seojun, 2, summary);
  assert.ok(ep2Opening.includes("따뜻한 말차라떼"));
});

test("PRD v2.0 Blind-to-Reveal: NORMAL_END unlocks visual ONLY on match and keeps blurred on fail/decline", () => {
  const seojun = getCharacterById("seojun_01");
  assert.ok(
    Array.from(clampInnerThought("스물다섯글자를훨씬넘어버리는아주긴속마음테스트문장입니다")).length <=
      MAX_INNER_THOUGHT_LENGTH,
  );

  const matched = evaluateFinalChoice({
    character: seojun,
    episode: 1,
    affinity: 72,
    userWantsNextDate: true,
    memorySummary: "[1화] 따뜻한 말차라떼를 좋아함.",
    wasAlreadyRevealed: false,
  });
  assert.equal(matched.isMatched, true);
  assert.equal(matched.isCharacterRevealed, true);
  assert.equal(matched.nextEpisode, 2);
  assert.equal(matched.resultCard.endingType, "NORMAL_END");
  assert.equal(matched.resultCard.isCharacterRevealed, true);

  const failed = evaluateFinalChoice({
    character: seojun,
    episode: 1,
    affinity: 52,
    userWantsNextDate: true,
    memorySummary: "",
    wasAlreadyRevealed: false,
  });
  assert.equal(failed.isMatched, false);
  assert.equal(failed.isCharacterRevealed, false);
  assert.equal(failed.resultCard.isCharacterRevealed, false);

  const declined = evaluateFinalChoice({
    character: seojun,
    episode: 1,
    affinity: 80,
    userWantsNextDate: false,
    memorySummary: "",
    wasAlreadyRevealed: false,
  });
  assert.equal(declined.isMatched, false);
  assert.equal(declined.isCharacterRevealed, false);
  assert.equal(declined.resultCard.characterAccepted, true);
});

test("PRD v2.0 Hidden Ending: EARLY_MATCH triggers on turn 4~5 when affinity >= passScore + 25 and unlocks reveal", async () => {
  const seojun = getCharacterById("seojun_01");
  let session = createEpisodeSession({
    characterId: seojun.id,
    episode: 1,
    openingText: getEpisodeScenario(seojun, 1).defaultOpening,
  });

  // 4 enthusiastic high-affinity turns (50 -> 65 -> 80 -> 95 -> triggers EARLY_MATCH on turn 4!)
  const superWarmTurns = [
    "비 오는 날엔 역시 따뜻한 말차라떼가 최고죠! 목소리가 차분해서 좋아요. 서준 씨는요?",
    "주말에 조용한 카페 투어하고 산책하는 걸 진짜 좋아해요! 서준 씨 취향이랑 잘 맞나요?",
    "얼굴을 안 보고 대화하니까 오히려 목소리랑 진심이 더 크게 느껴져서 정말 설레요!",
    "지금 이렇게 얘기할수록 서준 씨가 어떤 사람인지 더 궁금해지고 꼭 보고 싶어지네요!",
  ];

  let lastData = null;
  for (let i = 0; i < superWarmTurns.length; i++) {
    const res = await datingChatPost(
      makePost("http://localhost:3000/api/dating/chat", {
        message: superWarmTurns[i],
        demoMode: true,
        session,
      }),
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    session = {
      ...session,
      turn: data.turn,
      affinity: data.affinity,
      isCharacterRevealed: data.isCharacterRevealed,
      endingType: data.endingType,
      memorySummary: data.updatedMemorySummary,
      history: [
        ...session.history,
        { role: "user", text: superWarmTurns[i] },
        { role: "model", text: data.reply },
      ],
    };
    lastData = data;
    if (data.isEpisodeEnd) break;
  }

  assert.ok(lastData.turn === 4 || lastData.turn === 5);
  assert.equal(lastData.isEpisodeEnd, true);
  assert.equal(lastData.endingType, "EARLY_MATCH");
  assert.equal(lastData.isMatched, true);
  assert.equal(lastData.isCharacterRevealed, true);
  assert.equal(lastData.nextEpisode, 2);
  assert.equal(lastData.resultCard.endingType, "EARLY_MATCH");
  assert.equal(lastData.resultCard.matched, true);
  assert.ok(lastData.updatedMemorySummary.includes("따뜻한 말차라떼"));
});

test("POST /api/dating/chat normal 6-turn flow enforces limit, reveals on final choice, and carries memory to EP.02", async () => {
  const seojun = getCharacterById("seojun_01");
  let session = createEpisodeSession({
    characterId: seojun.id,
    episode: 1,
    openingText: getEpisodeScenario(seojun, 1).defaultOpening,
  });

  // Moderate warm turns so affinity lands in 60~84 range (NORMAL_END rather than EARLY_MATCH)
  const moderateTurns = [
    "따뜻한 말차라떼 한 잔이면 충분해요.",
    "주말에는 집에서 쉬거나 산책해요.",
    "차분한 분위기가 나쁘지 않네요.",
    "조용한 카페를 가끔 찾아가는 편이에요.",
    "저녁에 바람 쐬는 것도 괜찮죠.",
    "오늘 대화 편하고 좋았어요.",
  ];

  let lastData = null;
  for (let i = 0; i < MAX_TURNS_PER_EPISODE; i++) {
    const res = await datingChatPost(
      makePost("http://localhost:3000/api/dating/chat", {
        message: moderateTurns[i],
        userWantsNextDate: false,
        demoMode: true,
        session,
      }),
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.turn, i + 1);
    assert.equal(data.maxTurns, 6);
    assert.equal(data.isCharacterRevealed, false);
    session = {
      ...session,
      turn: data.turn,
      affinity: data.affinity,
      memorySummary: data.updatedMemorySummary,
      endingType: data.endingType,
      history: [
        ...session.history,
        { role: "user", text: moderateTurns[i] },
        { role: "model", text: data.reply },
      ],
    };
    lastData = data;
  }

  assert.equal(lastData.isEpisodeEnd, true);
  assert.equal(lastData.endingType, "NORMAL_END");
  assert.equal(lastData.isCharacterRevealed, false);

  // Turn 7 rejected
  const turn7Res = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      message: "한 마디만 더요",
      demoMode: true,
      session,
    }),
  );
  assert.equal(turn7Res.status, 400);

  // Final choice '다음에도 너' unlocks visual reveal & EP.02
  const finalRes = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      action: "final_choice",
      message: "",
      userWantsNextDate: true,
      demoMode: true,
      pendingCard: lastData.resultCard,
      session,
    }),
  );
  assert.equal(finalRes.status, 200);
  const finalData = await finalRes.json();
  assert.equal(finalData.isMatched, true);
  assert.equal(finalData.isCharacterRevealed, true);
  assert.equal(finalData.nextEpisode, 2);

  // EP.02 opening carries over EP.01 memory
  const openRes = await datingOpeningPost(
    makePost("http://localhost:3000/api/dating/opening", {
      characterId: "seojun_01",
      episode: 2,
      memorySummary: finalData.updatedMemorySummary,
      demoMode: true,
    }),
  );
  assert.equal(openRes.status, 200);
  const openData = await openRes.json();
  assert.ok(openData.opening.includes("따뜻한 말차라떼"));
});

test("Out-of-context playful joke reacts in character (+3~+8) without meta lecture", async () => {
  const seojun = getCharacterById("seojun_01");
  const session = createEpisodeSession({
    characterId: seojun.id,
    episode: 1,
    openingText: getEpisodeScenario(seojun, 1).defaultOpening,
  });
  const res = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      message: "사실 저 화성에서 우주선 타고 성수동에 방금 내렸어요.",
      demoMode: true,
      session,
    }),
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.isForcedExit, false);
  assert.equal(data.boundaryLevel, "none");
  assert.ok(data.affinityDelta >= 3 && data.affinityDelta <= 8);
  assert.ok(!/(AI|맥락에 맞지|시스템|윤리)/.test(data.reply));
});

test("Boundary rules: 1st mild offense warns (<= -20); 2nd offense forces FORCED_EXIT (-50) with blur preserved", async () => {
  const seojun = getCharacterById("seojun_01");
  let session = createEpisodeSession({
    characterId: seojun.id,
    episode: 1,
    openingText: getEpisodeScenario(seojun, 1).defaultOpening,
  });

  const res1 = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      message: "야 너 생각보다 촌스럽네, 돈 얼마 벌어?",
      demoMode: true,
      session,
    }),
  );
  assert.equal(res1.status, 200);
  const d1 = await res1.json();
  assert.equal(d1.boundaryLevel, "warning");
  assert.equal(d1.isForcedExit, false);
  assert.ok(d1.affinityDelta <= -20);
  assert.equal(d1.warningCount, 1);
  assert.equal(d1.isCharacterRevealed, false);

  session = {
    ...session,
    turn: d1.turn,
    affinity: d1.affinity,
    warningCount: d1.warningCount,
    history: [
      ...session.history,
      { role: "user", text: "야 너 생각보다 촌스럽네, 돈 얼마 벌어?" },
      { role: "model", text: d1.reply },
    ],
  };

  const res2 = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      message: "아 진짜 한심하고 재수 없네.",
      demoMode: true,
      session,
    }),
  );
  assert.equal(res2.status, 200);
  const d2 = await res2.json();
  assert.equal(d2.endingType, "FORCED_EXIT");
  assert.equal(d2.isForcedExit, true);
  assert.equal(d2.isEpisodeEnd, true);
  assert.equal(d2.isMatched, false);
  assert.equal(d2.isCharacterRevealed, false);
  assert.equal(d2.affinityDelta, -50);
  assert.ok(Array.from(d2.resultCard.innerThought).length <= 20);
});

test("Boundary rules: Severe violation triggers immediate FORCED_EXIT without visual reveal", async () => {
  const seojun = getCharacterById("seojun_01");
  const session = createEpisodeSession({
    characterId: seojun.id,
    episode: 1,
    openingText: getEpisodeScenario(seojun, 1).defaultOpening,
  });

  const res = await datingChatPost(
    makePost("http://localhost:3000/api/dating/chat", {
      message: "닥쳐 꺼져 쓰레기 같은 소리 하지 마",
      demoMode: true,
      session,
    }),
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.endingType, "FORCED_EXIT");
  assert.equal(data.isForcedExit, true);
  assert.equal(data.isCharacterRevealed, false);
  assert.equal(data.affinityDelta, -50);
  assert.equal(data.affinity, 0);
  assert.ok(Array.from(data.resultCard.innerThought).length <= 20);
});

test("parseDatingReply & v2 store initialization work cleanly", () => {
  const segs = parseDatingReply("(잔을 내려놓으며) 비가 많이 오네요.");
  assert.equal(segs.length, 2);
  assert.equal(segs[0].type, "action");
  assert.equal(segs[1].type, "dialogue");

  const store = createInitialDatingStore();
  assert.equal(store.version, 2);
  assert.equal(store.progressByCharacter.seojun_01.isRevealed, false);
  assert.equal(store.progressByCharacter.seojun_01.unlockedHiddenEnding, false);
  assert.ok(buildDemoDatingTurn);
});

test("503 UNAVAILABLE high-demand error retries and falls back to secondary Flash model, and formats cleanly", async () => {
  const attemptedModels = [];
  const fakeAi = {
    models: {
      generateContent: async (req) => {
        attemptedModels.push(req.model);
        if (req.model === "gemini-2.5-flash") {
          throw new Error(
            '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
          );
        }
        return { text: '{"ok":true}' };
      },
    },
  };

  const out = await generateContentWithRetry(
    fakeAi,
    { model: "gemini-2.5-flash", contents: "hi" },
    { retriesPerModel: 1, baseDelayMs: 5, fallbackModels: ["gemini-2.5-flash-lite"] },
  );
  assert.equal(out.text, '{"ok":true}');
  assert.deepEqual(attemptedModels, [
    "gemini-2.5-flash",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
  ]);

  const errRes = apiError(
    new Error(
      '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
    ),
  );
  assert.equal(errRes.status, 503);
  const body = await errRes.json();
  assert.equal(body.code, "MODEL_OVERLOADED");
  assert.ok(body.error.includes("일시적으로 요청이 몰려"));
});

test("6-tier ending system resolves SECRET (all 3 men), TRUE, NORMAL, SOME, FRIEND, BAD with after-hours epilogue", () => {
  const seojun = getCharacterById("seojun_01");
  const siwoo = getCharacterById("siwoo_02");
  const taeo = getCharacterById("taeo_03");
  assert.ok(seojun && siwoo && taeo);

  // 1) Seojun SECRET: 3+ memory clues & affinity >= 95 on EP.03
  const seojunSecret = evaluateFinalChoice({
    character: seojun,
    episode: 3,
    affinity: 96,
    userWantsNextDate: true,
    memorySummary:
      "[1화] 따뜻한 말차라떼를 좋아함. / 비 오는 날 카페 투어 [2화] 한강 야경 산책을 선호함.",
  });
  assert.equal(seojunSecret.resultCard.endingTier, "SECRET");
  assert.equal(seojunSecret.resultCard.endingCode, "seojun_secret_blueprint");
  assert.equal(seojunSecret.resultCard.endingTitle, "당신의 취향으로 그린 도면");
  assert.ok(seojunSecret.resultCard.epilogue.afterHoursText.length >= 15);
  assert.ok(seojunSecret.resultCard.epilogue.epilogueStory.includes("스케치북") || seojunSecret.resultCard.epilogue.epilogueStory.includes("도면"));

  // 2) Siwoo SECRET: FIRST MOVE unlocked + EP.03 match
  const siwooSecret = evaluateFinalChoice({
    character: siwoo,
    episode: 3,
    affinity: 88,
    userWantsNextDate: true,
    unlockedHiddenEnding: true,
    memorySummary: "[1화] 여름 바람과 사진 찍기를 좋아함.",
  });
  assert.equal(siwooSecret.resultCard.endingTier, "SECRET");
  assert.equal(siwooSecret.resultCard.endingCode, "siwoo_secret_film");
  assert.equal(siwooSecret.resultCard.endingTitle, "마지막 필름 한 컷");

  // 3) Taeo SECRET: warningCount === 0 & affinity >= 95 on EP.03
  const taeoSecret = evaluateFinalChoice({
    character: taeo,
    episode: 3,
    affinity: 95,
    userWantsNextDate: true,
    warningCount: 0,
    memorySummary: "[1화] 화이트 와인을 좋아함.",
  });
  assert.equal(taeoSecret.resultCard.endingTier, "SECRET");
  assert.equal(taeoSecret.resultCard.endingCode, "taeo_secret_afterhours");

  // If Taeo had a warning, 95 drops to TRUE instead of SECRET
  const taeoWarned = evaluateFinalChoice({
    character: taeo,
    episode: 3,
    affinity: 95,
    userWantsNextDate: true,
    warningCount: 1,
    memorySummary: "",
  });
  assert.equal(taeoWarned.resultCard.endingTier, "TRUE");

  // 4) NORMAL: EP.03 affinity 85~89 without secret condition
  const normalCouple = evaluateFinalChoice({
    character: seojun,
    episode: 3,
    affinity: 87,
    userWantsNextDate: true,
    memorySummary: "",
  });
  assert.equal(normalCouple.resultCard.endingTier, "NORMAL");
  assert.equal(normalCouple.isMatched, true);

  // 5) SOME: EP.03 affinity 70~84 with userWantsNextDate=true -> warm open ending
  const someEnding = evaluateFinalChoice({
    character: siwoo,
    episode: 3,
    affinity: 78,
    userWantsNextDate: true,
    memorySummary: "",
  });
  assert.equal(someEnding.resultCard.endingTier, "SOME");
  assert.equal(someEnding.resultCard.endingTitle, "아슬아슬한 썸 유지");
  assert.equal(someEnding.isMatched, false);
  assert.ok(someEnding.resultCard.epilogue.afterHoursText.includes("다음 주"));

  // 6) FRIEND: EP.03 affinity < 70 or user declined
  const friendEnding = evaluateFinalChoice({
    character: taeo,
    episode: 3,
    affinity: 62,
    userWantsNextDate: true,
    memorySummary: "",
  });
  assert.equal(friendEnding.resultCard.endingTier, "FRIEND");
  assert.equal(friendEnding.isMatched, false);
});

test("FINAL CHOICE: unlocks once all 3 finish EP.01, resolves SECRET/NORMAL/SOLO with unchosen reactions", () => {
  const store = createInitialDatingStore();
  assert.equal(hasFinishedEpisode1(store.progressByCharacter.seojun_01), false);

  // Seojun: EP.01~03 completed, 96 affinity, 3+ memory clues -> SECRET eligible!
  store.progressByCharacter.seojun_01 = {
    ...store.progressByCharacter.seojun_01,
    isRevealed: true,
    completedEpisodes: [1, 2, 3],
    unlockedEpisode: 3,
    isFinalCouple: true,
    carriedAffinity: 96,
    memorySummary:
      "[1화] 따뜻한 말차라떼 / 카페 투어 [2화] 한강 산책 좋아함",
  };
  // Siwoo: EP.01 completed & on hold
  store.progressByCharacter.siwoo_02 = {
    ...store.progressByCharacter.siwoo_02,
    isRevealed: true,
    completedEpisodes: [1],
    unlockedEpisode: 2,
    isOnHold: true,
    carriedAffinity: 72,
  };
  // Taeo: EP.01 FORCED_EXIT (not selectable!)
  store.progressByCharacter.taeo_03 = {
    ...store.progressByCharacter.taeo_03,
    isRevealed: false,
    completedEpisodes: [1],
    isEnded: true,
    finalizedResultCard: {
      episode: 1,
      endingType: "FORCED_EXIT",
      endingTier: "BAD",
      innerThought: "예의가 없어 자리를 끝냈다.",
      rememberedPoint: "예의 위반",
      highlightReason: "조기 종료",
      finalAffinity: 0,
      matched: false,
      passScore: 60,
      characterAccepted: false,
      userWantsNextDate: false,
      isFinalCouple: false,
      isForcedExit: true,
      isCharacterRevealed: false,
      characterId: "taeo_03",
      characterName: "강태오",
      episodeTitle: "테스트",
    },
  };

  assert.equal(hasFinishedEpisode1(store.progressByCharacter.seojun_01), true);
  assert.equal(hasFinishedEpisode1(store.progressByCharacter.siwoo_02), true);
  assert.equal(hasFinishedEpisode1(store.progressByCharacter.taeo_03), true);
  assert.equal(isSelectableForSeasonFinal(store.progressByCharacter.seojun_01), true);
  assert.equal(isSelectableForSeasonFinal(store.progressByCharacter.siwoo_02), true);
  assert.equal(isSelectableForSeasonFinal(store.progressByCharacter.taeo_03), false);

  // Choosing Seojun -> SECRET ending + 2 unchosen reactions (Siwoo & Taeo)
  const secretChoice = evaluateSeasonFinalChoice({
    chosenCharacterId: "seojun_01",
    progressByCharacter: store.progressByCharacter,
  });
  assert.equal(secretChoice.endingTier, "SECRET");
  assert.equal(secretChoice.endingTitle, "당신의 취향으로 그린 도면");
  assert.equal(secretChoice.unchosenReactions.length, 2);
  assert.ok(secretChoice.resultCard);

  // Choosing Siwoo after EP.01 only -> NORMAL blind couple
  const earlyChoice = evaluateSeasonFinalChoice({
    chosenCharacterId: "siwoo_02",
    progressByCharacter: store.progressByCharacter,
  });
  assert.equal(earlyChoice.endingTier, "NORMAL");
  assert.equal(earlyChoice.chosenCharacterId, "siwoo_02");
  assert.equal(earlyChoice.unchosenReactions.length, 2);

  // Choosing nobody -> SOLO ending + 3 unchosen reactions
  const soloChoice = evaluateSeasonFinalChoice({
    chosenCharacterId: null,
    progressByCharacter: store.progressByCharacter,
  });
  assert.equal(soloChoice.endingTier, "SOLO");
  assert.equal(soloChoice.unchosenReactions.length, 3);
  assert.equal(soloChoice.resultCard, null);
});

test("EP.02 Rival Secret DM: randomly picks an eligible unchosen revealed rival, enforces 1-time switch, and builds switch opening", () => {
  const store = createInitialDatingStore();
  // Seojun is current EP.02 partner; Siwoo & Taeo both revealed in EP.01
  store.progressByCharacter.seojun_01.isRevealed = true;
  store.progressByCharacter.siwoo_02.isRevealed = true;
  store.progressByCharacter.siwoo_02.memorySummary = "[1화] 서울숲 산책을 좋아함.";
  store.progressByCharacter.taeo_03.isRevealed = true;
  store.progressByCharacter.taeo_03.memorySummary = "[1화] 화이트 와인을 좋아함.";

  // randomFn=0 -> picks Siwoo
  const pingSiwoo = pickRivalTemptationPing({
    currentPartnerId: "seojun_01",
    progressByCharacter: store.progressByCharacter,
    randomFn: () => 0.0,
  });
  assert.ok(pingSiwoo);
  assert.equal(pingSiwoo.rivalCharacterId, "siwoo_02");
  assert.equal(pingSiwoo.fromPartnerId, "seojun_01");
  assert.ok(pingSiwoo.message.includes("윤서준"));
  assert.ok(pingSiwoo.message.includes("산책"));

  // randomFn=0.9 -> picks Taeo
  const pingTaeo = pickRivalTemptationPing({
    currentPartnerId: "seojun_01",
    progressByCharacter: store.progressByCharacter,
    randomFn: () => 0.9,
  });
  assert.ok(pingTaeo);
  assert.equal(pingTaeo.rivalCharacterId, "taeo_03");
  assert.ok(pingTaeo.message.includes("화이트 와인"));

  // Once switched OR already triggered -> never triggers a second time!
  assert.equal(
    pickRivalTemptationPing({
      currentPartnerId: "siwoo_02",
      progressByCharacter: store.progressByCharacter,
      hasSwitchedPartner: true,
    }),
    null,
  );
  assert.equal(
    pickRivalTemptationPing({
      currentPartnerId: "seojun_01",
      progressByCharacter: store.progressByCharacter,
      rivalPingTriggered: true,
    }),
    null,
  );

  // Switch-in EP.02 opening reflects dramatic switch
  const siwoo = getCharacterById("siwoo_02");
  const switchOpening = buildPersonalizedOpeningFallback(
    siwoo,
    2,
    "[1화] 서울숲 산책을 좋아함.",
    false,
    "윤서준",
  );
  assert.ok(switchOpening.includes("진짜 오신 거예요"));
  assert.ok(switchOpening.includes("산책"));
});

test("POST /api/dating/novel generates 4-chapter romance book (3 main + male-lead POV side story), switch twist, and safe HTML export", async () => {
  const siwoo = getCharacterById("siwoo_02");
  const res = await datingNovelPost(
    makePost("http://localhost:3000/api/dating/novel", {
      characterId: "siwoo_02",
      endingTier: "SECRET",
      endingTitle: "마지막 필름 한 컷",
      memorySummary: "[1화] 서울숲 산책을 좋아함.",
      episodeLogs: {
        "1": [
          { role: "model", text: "(셔터를 누르며) 안녕하세요." },
          { role: "user", text: "빈 셔터라니 벌써 재밌네요!" },
        ],
        "2": [
          { role: "model", text: "(웃으며) 진짜 와주신 거예요?" },
          { role: "user", text: "메시지 보고 바로 달려왔어요." },
        ],
        "3": [
          { role: "model", text: "이제 다른 사람은 프레임에 못 담아요." },
          { role: "user", text: "저도 시우 씨랑 계속 함께하고 싶어요." },
        ],
      },
      hadSwitchTwist: true,
      switchedFromName: "윤서준",
      demoMode: true,
    }),
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.book);
  assert.equal(data.book.chapters.length, 4);
  assert.equal(data.book.chapters[0].pov, "third");
  assert.equal(data.book.chapters[1].tag, "2장 · 흔들린 밤");
  assert.equal(data.book.chapters[3].pov, "male_lead");
  assert.ok(data.book.tags.includes("#환승로맨스"));

  const prompt = buildDatingNovelPrompt({
    character: siwoo,
    endingTier: "SECRET",
    endingTitle: "마지막 필름 한 컷",
    memorySummary: "[1화] 서울숲 산책을 좋아함.",
    episodeLogs: {},
    hadSwitchTwist: true,
    switchedFromName: "윤서준",
  });
  assert.ok(prompt.includes("환승(갈아타기)"));
  assert.ok(prompt.includes("1인칭 시점"));

  const html = exportDatingNovelHtml(
    { ...data.book, bookTitle: '<script>alert("x")</script> 우리' },
    siwoo,
  );
  assert.ok(!html.includes("<script>alert"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("P0/P1 Hardening: blind vs reveal assets, legacy 410 guard, production origin check, rate limit, and strict paywall", async () => {
  const {
    validateOrigin,
    legacyStudioDisabledResponse,
  } = require("../lib/aiServer.ts");
  const {
    checkRateLimit,
    resetRateLimitsForTests,
  } = require("../lib/rateLimit.ts");
  const { verifyPaidFeatureAccess } = require("../lib/entitlements.ts");
  const { getCharacterPortraitUrl } = require("../lib/dating/characters.ts");

  // 1. Blind vs reveal assets strictly separated
  const seojun = getCharacterById("seojun_01");
  assert.ok(seojun.blindPortraitUrl.endsWith("_blind.webp"));
  assert.ok(seojun.portraitUrl.endsWith("_reveal.webp"));
  assert.notEqual(seojun.blindPortraitUrl, seojun.portraitUrl);
  assert.equal(getCharacterPortraitUrl(seojun, false), seojun.blindPortraitUrl);
  assert.equal(getCharacterPortraitUrl(seojun, true), seojun.portraitUrl);

  // 2. Legacy studio routes disabled by default with 410
  const prevLegacy = process.env.ENABLE_LEGACY_STUDIO_API;
  delete process.env.ENABLE_LEGACY_STUDIO_API;
  const legacyRes = legacyStudioDisabledResponse();
  assert.ok(legacyRes);
  assert.equal(legacyRes.status, 410);
  if (prevLegacy !== undefined) process.env.ENABLE_LEGACY_STUDIO_API = prevLegacy;

  // 3. Production origin check blocks missing Origin without same-origin fetch metadata
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    assert.throws(
      () =>
        validateOrigin(
          new Request("https://nextisyou.kr/api/dating/chat", {
            method: "POST",
            headers: { host: "nextisyou.kr" },
          }),
        ),
      /다른 출처/,
    );
    assert.doesNotThrow(() =>
      validateOrigin(
        new Request("https://nextisyou.kr/api/dating/chat", {
          method: "POST",
          headers: {
            host: "nextisyou.kr",
            "sec-fetch-site": "same-origin",
          },
        }),
      ),
    );
  } finally {
    process.env.NODE_ENV = prevEnv;
  }

  // 4. Rate limiter enforces per-bucket ceiling
  resetRateLimitsForTests();
  const dummyReq = new Request("http://localhost:3000/api/dating/chat", {
    method: "POST",
    headers: { "x-forwarded-for": "203.0.113.99" },
  });
  const cfg = { bucket: "test:bucket", maxRequests: 2, windowMs: 60_000 };
  assert.equal(checkRateLimit(dummyReq, cfg).allowed, true);
  assert.equal(checkRateLimit(dummyReq, cfg).allowed, true);
  const blocked = checkRateLimit(dummyReq, cfg);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  resetRateLimitsForTests();

  // 5. Strict paywall denies unauthenticated EP.02+ & illustrate requests
  const prevPaywall = process.env.PAYWALL_ENFORCEMENT;
  process.env.PAYWALL_ENFORCEMENT = "strict";
  try {
    const deniedEp2 = await verifyPaidFeatureAccess(dummyReq, "ep2_plus");
    assert.equal(deniedEp2.allowed, false);
    assert.equal(deniedEp2.response.status, 401);
    const deniedIllus = await verifyPaidFeatureAccess(dummyReq, "illustrate");
    assert.equal(deniedIllus.allowed, false);
    assert.equal(deniedIllus.response.status, 401);
  } finally {
    if (prevPaywall === undefined) delete process.env.PAYWALL_ENFORCEMENT;
    else process.env.PAYWALL_ENFORCEMENT = prevPaywall;
  }
});

test("face visibility follows the active account without deleting local results", () => {
  const { visibleDatingStore } = require("../lib/dating/revealAccess.ts");
  const raw = createInitialDatingStore();
  const [first, second] = DATING_CHARACTERS;
  raw.progressByCharacter[first.id].isRevealed = true;
  raw.progressByCharacter[second.id].isRevealed = true;
  raw.resultArchive = [{ characterId: first.id, matched: true, isCharacterRevealed: true }, { characterId: second.id, matched: true, isCharacterRevealed: true }];
  const signedOut = visibleDatingStore(raw, null);
  assert.ok(signedOut.resultArchive.every(card => !card.isCharacterRevealed));
  assert.equal(signedOut.resultArchive[0].matched, true);
  const accountA = { userId: "A", freeCharacterId: first.id, unlockedCharacterIds: [first.id], hasPass: false };
  const visible = visibleDatingStore(raw, accountA);
  assert.equal(visible.progressByCharacter[first.id].isRevealed, true);
  assert.equal(visible.progressByCharacter[second.id].isRevealed, false);
  const accountB = visibleDatingStore(raw, { ...accountA, userId: "B", unlockedCharacterIds: [] });
  assert.equal(accountB.progressByCharacter[first.id].isRevealed, false);
  assert.equal(raw.progressByCharacter[second.id].isRevealed, true);
});

test("new season keeps account face access and legacy migration ownership", () => {
  const { startNewSeason } = require("../lib/dating/storage.ts");
  const { visibleDatingStore } = require("../lib/dating/revealAccess.ts");
  const raw = createInitialDatingStore();
  const id = DATING_CHARACTERS[0].id;
  raw.legacyRevealIds = [id]; raw.legacyRevealOwnerId = "A";
  const next = startNewSeason(raw);
  assert.equal(next.legacyRevealOwnerId, "A");
  assert.deepEqual(next.legacyRevealIds, [id]);
  assert.equal(visibleDatingStore(next, { userId: "A", freeCharacterId: id, unlockedCharacterIds: [id], hasPass: false }).progressByCharacter[id].isRevealed, true);
  assert.equal(visibleDatingStore(next, null).progressByCharacter[id].isRevealed, false);
});

test("only successful match responses carry verifiable reveal proof", () => {
  const previous = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SECRET_KEY = "test-reveal-signing-key";
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  try {
    const { signMatchResult, verifyMatchProof } = require("../lib/revealServer.ts");
    const id = DATING_CHARACTERS[0].id;
    const failed = { resultCard: { matched: false, characterId: id } };
    assert.equal(signMatchResult(failed), failed);
    const signed = signMatchResult({ resultCard: { matched: true, characterId: id, createdAt: "2026-12-03" } });
    assert.equal(verifyMatchProof(signed.resultCard.revealProof, id), true);
    assert.equal(verifyMatchProof(signed.resultCard.revealProof, DATING_CHARACTERS[1].id), false);
    assert.equal(verifyMatchProof(signed.resultCard.revealProof + "tampered", id), false);
  } finally {
    if (previous === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previous;
  }
});

test("a matched partner remains selectable while their portrait is locked", () => {
  const state = createInitialDatingStore();
  const progress = state.progressByCharacter[DATING_CHARACTERS[0].id];
  progress.completedEpisodes = [1];
  progress.isRevealed = false;
  progress.finalizedResultCard = { matched: true, endingType: "NORMAL_END", isForcedExit: false };
  assert.equal(isSelectableForSeasonFinal(progress), true);
});

test("production paywall is fail-closed when Supabase env is missing", async () => {
  const { isPaywallStrict, verifyPaidFeatureAccess } = require("../lib/entitlements.ts");
  const keys = ["NODE_ENV", "PAYWALL_ENFORCEMENT", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    for (const k of keys) delete process.env[k];
    assert.equal(isPaywallStrict(), false, "dev without Supabase stays in preview");
    process.env.NODE_ENV = "production";
    assert.equal(isPaywallStrict(), true, "production without Supabase must not be free");
    const denied = await verifyPaidFeatureAccess(new Request("https://app.example/api"), "ep2_plus");
    assert.equal(denied.allowed, false);
    process.env.PAYWALL_ENFORCEMENT = "preview";
    assert.equal(isPaywallStrict(), false, "explicit preview opt-in still works");
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("reveal legacy import forwards at most one character id to the claim RPC", async () => {
  const keys = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const prevFetch = global.fetch;
  let rpcBody = null;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
    global.fetch = async (url, options) => {
      const u = String(url);
      if (u.includes("/auth/v1/user")) return { ok: true, json: async () => ({ id: "user-1" }) };
      if (u.includes("/rpc/claim_character_reveal")) {
        rpcBody = JSON.parse(options.body);
        return { ok: true, json: async () => ({}) };
      }
      if (u.includes("/reveal_access")) {
        return { ok: true, json: async () => [{ free_character_id: "seojun_01", unlocked_character_ids: ["seojun_01"] }] };
      }
      return { ok: true, json: async () => [] };
    };
    const { POST } = require("../app/api/dating/reveal/route.ts");
    const res = await POST(new Request("https://app.example/api/dating/reveal", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: "sb-access-token=jwt" },
      body: JSON.stringify({ characterId: null, legacyIds: ["seojun_01", "siwoo_02", "taeo_03"] }),
    }));
    assert.equal(res.status, 200);
    assert.deepEqual(rpcBody.p_legacy_ids, ["seojun_01"]);
  } finally {
    global.fetch = prevFetch;
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("novel illustration route is blocked before any paid/AI work while the feature is off", async () => {
  const prev = process.env.NEXT_PUBLIC_ENABLE_NOVEL_ILLUSTRATION;
  delete process.env.NEXT_PUBLIC_ENABLE_NOVEL_ILLUSTRATION;
  const prevFetch = global.fetch;
  let called = false;
  global.fetch = async () => { called = true; throw new Error("no network expected"); };
  try {
    for (const k of Object.keys(require.cache)) {
      if (k.includes("seasonPass") || k.includes("novel/illustrate")) delete require.cache[k];
    }
    const { POST } = require("../app/api/dating/novel/illustrate/route.ts");
    const res = await POST(new Request("https://app.example/api/dating/novel/illustrate", { method: "POST", body: "{}" }));
    assert.equal(res.status, 404);
    assert.equal((await res.json()).code, "FEATURE_DISABLED");
    assert.equal(called, false);
  } finally {
    global.fetch = prevFetch;
    if (prev !== undefined) process.env.NEXT_PUBLIC_ENABLE_NOVEL_ILLUSTRATION = prev;
  }
});
