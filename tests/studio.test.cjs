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
  buildCharacterVisualAnchor,
  buildChatSystemPrompt,
  parseAssistantMessage,
  DEMO_SAMPLE_PERSONA,
} = require("../lib/persona.ts");
const {
  DEMO_HAJIN_SCENARIOS,
  DEMO_LOCAL_MAX_TURNS,
  getDemoLocalReply,
  getEffectiveScenarios,
  getFallbackContinuationChips,
} = require("../lib/scenarios.ts");
const {
  computeAffection,
  emptyStudio,
  getMoodStats,
  recoverStudio,
  recoverStudioWithReport,
  isDuplicate,
  MOOD_EXPRESSION,
} = require("../lib/studio.ts");
const {
  bundleMedia,
  restoreManifest,
  zipFiles,
  unzipOwnArchive,
} = require("../lib/archive.ts");
const {
  buildNovelizationPrompt,
  buildNovelMarkdownBundle,
  buildSceneIllustrationPrompt,
  exportNovelAsHtml,
  createDemoSampleNovel,
  matchCardsForScene,
} = require("../lib/novel.ts");
const { findCardAssetImpact } = require("../lib/mediaAssets.ts");
const { readRequest, validateImageBuffer } = require("../lib/aiServer.ts");

test("M1: metadata stays hidden at every streaming boundary", () => {
  const tag = "[MOOD: shy | AFFECTION: +3]";
  for (let n = 1; n <= tag.length; n++)
    assert.equal(parseAssistantMessage(tag.slice(0, n)).cleanText, "");
  const parsed = parseAssistantMessage(tag + '\n"안녕"');
  assert.equal(parsed.mood, "shy");
  assert.equal(parsed.affectionDelta, 3);
  assert.equal(parsed.cleanText, '"안녕"');
});

test("M1: unknown metadata is hidden and affection clamped", () => {
  assert.equal(
    parseAssistantMessage("[MOOD: broken | AFFECTION: nope]\nhello").cleanText,
    "hello",
  );
  assert.equal(
    parseAssistantMessage("[MOOD: calm | AFFECTION: +99]").affectionDelta,
    3,
  );
  assert.equal(
    parseAssistantMessage("[MOOD: calm | AFFECTION: -99]").affectionDelta,
    -2,
  );
});

test("M1: computeAffection applies delta once per message ID and ignores incomplete turns", () => {
  const messages = [
    { id: "m1", role: "assistant", affectionDelta: 3, status: "complete" },
    { id: "m1", role: "assistant", affectionDelta: 3, status: "complete" },
    { id: "m2", role: "assistant", affectionDelta: 2, status: "streaming" },
    { id: "m3", role: "assistant", affectionDelta: 3, status: "interrupted" },
    { id: "m4", role: "user", affectionDelta: 3 },
    { id: "m5", role: "assistant", affectionDelta: -1, status: "complete" },
  ];
  assert.equal(computeAffection(messages, 35), 37);
});

test("M1: six moods map to five expression assets and mood stats count surprised fallback", () => {
  assert.equal(new Set(Object.values(MOOD_EXPRESSION)).size, 5);
  assert.equal(MOOD_EXPRESSION.surprised, "neutral");
  const stats = getMoodStats([
    { role: "assistant", mood: "surprised", status: "complete" },
    { role: "assistant", mood: "warm", status: "complete" },
    { role: "assistant", mood: "surprised", status: "interrupted" },
  ]);
  assert.equal(stats.total, 2);
  assert.equal(stats.surprisedFallbackCount, 1);
});

test("M1: shared visual anchor cues flow into scene illustration prompt", () => {
  const anchor = buildCharacterVisualAnchor(DEMO_SAMPLE_PERSONA);
  const prompt = buildSceneIllustrationPrompt(
    DEMO_SAMPLE_PERSONA,
    "Summer street sunset",
  );
  assert.ok(prompt.includes(anchor));
  assert.ok(prompt.includes(DEMO_SAMPLE_PERSONA.visualCues.appearance));
  assert.ok(prompt.includes(DEMO_SAMPLE_PERSONA.visualCues.outfit));
});

test("M1: server image validation accepts real PNG and rejects spoofed MIME or garbage", async () => {
  const sharp = require("sharp");
  const pngBuffer = await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 20, g: 40, b: 80 },
    },
  })
    .png()
    .toBuffer();

  await validateImageBuffer(pngBuffer, "image/png");
  await assert.rejects(
    () => validateImageBuffer(pngBuffer, "image/jpeg"),
    /이미지 형식/,
  );
  await assert.rejects(
    () => validateImageBuffer(Buffer.from("not-an-image"), "image/png"),
    /이미지 형식/,
  );
  await assert.rejects(
    () => validateImageBuffer(pngBuffer, "image/svg+xml"),
    /형식의 이미지만/,
  );
});

test("M1/M4: refresh interrupts active work with report and cleans broken novel card links", () => {
  const s = emptyStudio();
  s.expressions.smile = { status: "generating" };
  s.messages = [
    {
      id: "1",
      role: "assistant",
      content: "partial",
      status: "streaming",
      affectionDelta: 2,
    },
  ];
  s.novel = createDemoSampleNovel("/sample-character.webp");
  s.novel.scenes[0].cardId = "deleted-card-id";
  const { studio, report } = recoverStudioWithReport(s);
  assert.equal(studio.expressions.smile.status, "failed");
  assert.equal(studio.messages[0].status, "interrupted");
  assert.equal(studio.messages[0].affectionDelta, undefined);
  assert.equal(studio.novel.scenes[0].cardId, undefined);
  assert.equal(studio.novel.scenes[0].illustration.imageUrl, "/sample-character.webp");
  assert.equal(report.interruptedMessages, 1);
  assert.equal(report.interruptedExpressions, 1);
  assert.equal(report.detachedSceneCardLinks, 1);
});

test("M2: findCardAssetImpact reports linked novel scenes and shared media references", () => {
  const s = emptyStudio();
  const cardImg = "data:image/png;base64,AQID";
  s.cards = [
    {
      id: "card-1",
      sessionId: s.sessionId,
      personaVersion: 1,
      personaSnapshot: DEMO_SAMPLE_PERSONA,
      referenceImage: "/sample-character.webp",
      title: "약속의 순간",
      summary: "요약",
      eventType: "promise",
      sourceMessageIds: ["m1"],
      sourceMessagesSnapshot: [
        { id: "m1", role: "assistant", content: '"약속할게."' },
      ],
      origin: "manual",
      image: cardImg,
      imageStatus: "ready",
      createdAt: "2026-11-27T00:00:00Z",
      updatedAt: "2026-11-27T00:00:00Z",
    },
  ];
  s.novel = createDemoSampleNovel("/sample-character.webp");
  s.novel.scenes[1].cardId = "card-1";
  s.novel.scenes[1].illustration.imageUrl = cardImg;

  const impact = findCardAssetImpact(s, "card-1");
  assert.equal(impact.linkedScenes.length, 1);
  assert.equal(impact.linkedScenes[0].index, 2);
  assert.equal(impact.imageSharedElsewhere, true);
});

test("M3: overlapping events deduplicate only within the session and type", () => {
  const draft = {
    title: "약속",
    summary: "",
    eventType: "promise",
    sourceMessageIds: ["a", "b"],
  };
  const items = [{ ...draft, sessionId: "s" }];
  assert.ok(
    isDuplicate({ ...draft, sourceMessageIds: ["b", "c"] }, "s", items),
  );
  assert.ok(!isDuplicate(draft, "other", items));
  assert.ok(!isDuplicate({ ...draft, eventType: "conflict" }, "s", items));
});

test("M3: matchCardsForScene recommends overlapping illustrated cards and excludes text-only cards", () => {
  const baseCard = {
    sessionId: "s1",
    personaVersion: 1,
    personaSnapshot: DEMO_SAMPLE_PERSONA,
    referenceImage: "/sample-character.webp",
    summary: "요약",
    eventType: "promise",
    sourceMessagesSnapshot: [{ id: "m1", role: "assistant", content: "원문" }],
    origin: "manual",
    createdAt: "now",
    updatedAt: "now",
  };
  const cards = [
    {
      ...baseCard,
      id: "c-overlap-illustrated",
      title: "겹치는 삽화 카드",
      sourceMessageIds: ["m2", "m3"],
      image: "data:image/png;base64,AQID",
      imageStatus: "ready",
    },
    {
      ...baseCard,
      id: "c-overlap-textonly",
      title: "겹치는 텍스트 전용 카드",
      sourceMessageIds: ["m2"],
      image: undefined,
      imageStatus: "idle",
    },
    {
      ...baseCard,
      id: "c-other-illustrated",
      title: "다른 구간 삽화 카드",
      sourceMessageIds: ["m9"],
      image: "data:image/png;base64,BAUG",
      imageStatus: "ready",
    },
  ];

  const matched = matchCardsForScene({ sourceMessageIds: ["m1", "m2"] }, cards);
  assert.deepEqual(
    matched.recommended.map((c) => c.id),
    ["c-overlap-illustrated"],
  );
  assert.deepEqual(
    matched.manual.map((c) => c.id),
    ["c-other-illustrated"],
  );
  assert.equal(matched.textOnlyOverlappingCount, 1);
});

test("M3: HTML escapes title, paragraphs, quotes, and image attributes", () => {
  const novel = createDemoSampleNovel('x" onerror="alert(1)');
  novel.seriesTitle = "<script>bad</script>'test'";
  const html = exportNovelAsHtml(novel);
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes('src="x" onerror='));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&#39;test&#39;"));
});

test("M3: Markdown ZIP bundle emits valid relative assets and skips disabled scene images", async () => {
  const coverData = "data:image/png;base64,AQID";
  const enabledData = "data:image/png;base64,BAUG";
  const disabledData = "data:image/png;base64,BwgJ";
  const novel = createDemoSampleNovel(coverData);
  novel.scenes[0].illustration.enabled = true;
  novel.scenes[0].illustration.imageUrl = enabledData;
  novel.scenes[1].illustration.enabled = false;
  novel.scenes[1].illustration.imageUrl = disabledData;

  const { markdown, files } = await buildNovelMarkdownBundle(novel);
  const zipBlob = zipFiles(files);
  const restored = await unzipOwnArchive(new File([zipBlob], "novel.zip"));

  assert.ok(restored.has("novel.md"));
  // Only cover + enabled scene image should be in assets/ (2 images + novel.md = 3 files)
  assert.equal(restored.size, 3);
  const assetRefs = [...markdown.matchAll(/!\[[^\]]*\]\((assets\/[^)]+)\)/g)].map(
    (m) => m[1],
  );
  assert.equal(assetRefs.length, 2);
  for (const ref of assetRefs) {
    assert.ok(restored.has(ref), `Missing referenced asset: ${ref}`);
  }
});

test("M4: backup rejects invalid version, unsafe images and forged quotes", () => {
  assert.throws(() => recoverStudio({ ...emptyStudio(), version: 2 }));
  assert.throws(() =>
    recoverStudio({ ...emptyStudio(), imageUrl: "javascript:alert(1)" }),
  );
  const s = emptyStudio();
  s.cards = [
    {
      id: "c",
      sessionId: "s",
      personaVersion: 1,
      personaSnapshot: DEMO_SAMPLE_PERSONA,
      referenceImage: "/sample-character.webp",
      title: "카드",
      summary: "",
      eventType: "other",
      sourceMessageIds: ["m"],
      sourceMessagesSnapshot: [{ id: "m", role: "assistant", content: "원문" }],
      quote: { messageId: "m", start: 0, end: 2, text: "가짜" },
      origin: "manual",
      imageStatus: "idle",
      createdAt: "now",
      updatedAt: "now",
    },
  ];
  assert.throws(() => recoverStudio(s), /인용문/);
});

test("M4: full project ZIP backup & restore roundtrip preserves messages, expressions, cards, and novel assets", async () => {
  const s = emptyStudio();
  const baseImg = "data:image/png;base64,AQID";
  const smileImg = "data:image/png;base64,BAUG";
  const cardImg = "data:image/png;base64,BwgJ";
  s.persona = DEMO_SAMPLE_PERSONA;
  s.imageUrl = baseImg;
  s.stage = "chat";
  s.messages = [
    {
      id: "m-open",
      role: "assistant",
      content: '*미소 짓는다.* "안녕!"',
      mood: "warm",
      affectionDelta: 2,
      status: "complete",
    },
  ];
  s.expressions = {
    smile: { image: smileImg, status: "ready" },
  };
  s.cards = [
    {
      id: "card-1",
      sessionId: s.sessionId,
      personaVersion: s.personaVersion,
      personaSnapshot: DEMO_SAMPLE_PERSONA,
      referenceImage: baseImg,
      title: "첫 인사",
      summary: "반갑게 인사했다.",
      eventType: "first_meeting",
      sourceMessageIds: ["m-open"],
      sourceMessagesSnapshot: s.messages,
      quote: { messageId: "m-open", start: 10, end: 15, text: '"안녕!"' },
      origin: "manual",
      image: cardImg,
      imageStatus: "ready",
      createdAt: "2026-11-27T00:00:00Z",
      updatedAt: "2026-11-27T00:00:00Z",
    },
  ];
  s.novel = createDemoSampleNovel(baseImg);
  s.novel.scenes[0].cardId = "card-1";
  s.novel.scenes[0].illustration.imageUrl = cardImg;

  const { manifest, files } = await bundleMedia(s);
  files.set("project.json", new TextEncoder().encode(JSON.stringify(manifest)));
  const zipBlob = zipFiles(files);

  const unzipped = await unzipOwnArchive(
    new File([zipBlob], "persona-studio-backup.zip"),
  );
  const restoredJson = JSON.parse(
    new TextDecoder().decode(unzipped.get("project.json")),
  );
  const restoredStudio = recoverStudio(
    await restoreManifest(restoredJson, unzipped),
  );

  assert.equal(restoredStudio.messages[0].content, s.messages[0].content);
  assert.equal(restoredStudio.expressions.smile.image, smileImg);
  assert.equal(restoredStudio.cards[0].image, cardImg);
  assert.equal(restoredStudio.cards[0].quote.text, '"안녕!"');
  assert.equal(restoredStudio.novel.scenes[0].illustration.imageUrl, cardImg);

  // Missing asset reference must be rejected
  unzipped.delete("assets/image-1.png");
  await assert.rejects(
    () => restoreManifest(restoredJson, unzipped),
    /백업 이미지 연결/,
  );
});

test("M4: ZIP backup preserves Korean and image bytes; corruption rejected", async () => {
  const files = new Map([
    ["project.json", new TextEncoder().encode('{"제목":"기억"}')],
    ["assets/image-1.png", new Uint8Array([1, 2, 3, 4])],
  ]);
  const blob = zipFiles(files);
  const restored = await unzipOwnArchive(new File([blob], "backup.zip"));
  assert.deepEqual(restored, files);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  bytes[42] ^= 1;
  await assert.rejects(() => unzipOwnArchive(new File([bytes], "bad.zip")));
});

test("M4: concurrent archive media packing deduplicates without overwriting assets", async () => {
  const a = "data:image/png;base64,AQID";
  const b = "data:image/png;base64,BAUG";
  const { manifest, files } = await bundleMedia({ a, again: a, b });
  assert.equal(files.size, 2);
  assert.equal(manifest.a.$asset, manifest.again.$asset);
  assert.notEqual(manifest.a.$asset, manifest.b.$asset);
  assert.deepEqual([...files.get(manifest.a.$asset)], [1, 2, 3]);
  assert.deepEqual([...files.get(manifest.b.$asset)], [4, 5, 6]);
});

test("M2/M3: card API validates model references, null recommendations and missing key", async () => {
  const originalLoad = Module._load;
  let fakeOutput = {
    hasEvent: true,
    title: "약속",
    summary: "다음 날 만나기로 했다.",
    eventType: "promise",
    sourceMessageIds: ["m"],
  };
  Module._load = function (name, ...args) {
    const loaded = originalLoad.call(this, name, ...args);
    if (name === "@google/genai")
      return {
        ...loaded,
        GoogleGenAI: class {
          models = {
            generateContent: async () => ({ text: JSON.stringify(fakeOutput) }),
          };
        },
      };
    return loaded;
  };
  const previous = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only-not-a-real-key";
  const aiServerPath = require.resolve("../lib/aiServer.ts");
  const cardServerPath = require.resolve("../lib/cardServer.ts");
  const cachedAiServer = require.cache[aiServerPath];
  const cachedCardServer = require.cache[cardServerPath];
  delete require.cache[aiServerPath];
  delete require.cache[cardServerPath];
  try {
    const { cardResponse } = require("../lib/cardServer.ts");
    const body = {
      persona: DEMO_SAMPLE_PERSONA,
      messages: [
        {
          id: "m",
          role: "assistant",
          content: "내일 만나자.",
          status: "complete",
        },
      ],
    };
    const request = () =>
      new Request("http://localhost/api/cards/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    let response = await cardResponse(request(), false);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).draft.sourceMessageIds, ["m"]);
    fakeOutput = { ...fakeOutput, sourceMessageIds: ["invented"] };
    response = await cardResponse(request(), false);
    assert.equal(response.status, 502);
    fakeOutput = { ...fakeOutput, hasEvent: false };
    response = await cardResponse(request(), true);
    assert.equal((await response.json()).draft, null);
    delete process.env.GEMINI_API_KEY;
    response = await cardResponse(request(), false);
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /GEMINI_API_KEY/);
  } finally {
    Module._load = originalLoad;
    if (cachedAiServer) require.cache[aiServerPath] = cachedAiServer;
    else delete require.cache[aiServerPath];
    if (cachedCardServer) require.cache[cardServerPath] = cachedCardServer;
    else delete require.cache[cardServerPath];
    if (previous === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous;
  }
});

test("M1: origin validation handles normalized localhost URLs and rejects foreign sites", async () => {
  const request = (origin) =>
    new Request("http://localhost:3010/api/cards/draft", {
      method: "POST",
      headers: { host: "127.0.0.1:3010", origin },
      body: '{"ok":true}',
    });
  assert.deepEqual(await readRequest(request("http://127.0.0.1:3010")), {
    ok: true,
  });
  await assert.rejects(
    () => readRequest(request("https://foreign.example")),
    /다른 출처/,
  );
});

test("Scenarios & NEXT tag: trailing [NEXT: ...] stays hidden at every streaming boundary and parses cleanly", () => {
  const body = '*우산을 기울인다.* "이쪽으로 와."';
  const suffix = '\n[NEXT: "고마워" | *가까이 선다* | "버스 온다"]';
  const full = `[MOOD: warm | AFFECTION: +2]\n${body}${suffix}`;

  for (let i = 1; i < suffix.length; i++) {
    const partial = `[MOOD: warm | AFFECTION: +2]\n${body}${suffix.slice(0, i)}`;
    const parsed = parseAssistantMessage(partial);
    assert.equal(parsed.cleanText, body);
    assert.ok(!parsed.cleanText.includes("[NEXT"));
  }

  const complete = parseAssistantMessage(full);
  assert.equal(complete.mood, "warm");
  assert.equal(complete.affectionDelta, 2);
  assert.equal(complete.cleanText, body);
  assert.deepEqual(complete.nextChoices, ['"고마워"', "*가까이 선다*", '"버스 온다"']);
});

test("Scenarios: activeScenario flows into chat and novelization prompts without extra API calls", () => {
  const sc = DEMO_HAJIN_SCENARIOS[0];
  const chatPrompt = buildChatSystemPrompt(DEMO_SAMPLE_PERSONA, 40, sc);
  assert.ok(chatPrompt.includes(sc.title));
  assert.ok(chatPrompt.includes(sc.hook));
  assert.ok(chatPrompt.includes("[NEXT:"));

  const novelPrompt = buildNovelizationPrompt(
    DEMO_SAMPLE_PERSONA,
    [
      {
        id: "m1",
        role: "assistant",
        content: `[MOOD: warm | AFFECTION: +2]\n"안녕"\n[NEXT: A | B | C]`,
      },
    ],
    { perspective: "first", style: "modern-calm", length: "short" },
    sc,
  );
  assert.ok(novelPrompt.includes(sc.title));
  assert.ok(!novelPrompt.includes("[NEXT:"));
});

test("0-cost local onboarding: demo replies provide 3 turns with mood, affection, and nextChoices for all Hajin scenarios", () => {
  for (const sc of DEMO_HAJIN_SCENARIOS) {
    for (let turn = 0; turn < DEMO_LOCAL_MAX_TURNS; turn++) {
      const reply = getDemoLocalReply(sc.id, turn, "테스트 입력");
      assert.ok(reply, `Expected local reply for ${sc.id} turn ${turn}`);
      const parsed = parseAssistantMessage(reply.rawText);
      assert.equal(parsed.mood, reply.mood);
      assert.equal(parsed.affectionDelta, reply.affectionDelta);
      assert.ok(parsed.cleanText.length > 0);
      assert.ok(parsed.nextChoices.length >= 2);
      assert.ok(!parsed.cleanText.includes("[NEXT"));
    }
    assert.equal(getDemoLocalReply(sc.id, DEMO_LOCAL_MAX_TURNS, "4턴"), null);
  }
});

test("Legacy saved personas without scenarios still get 3 playable scenarios and continuation chips", () => {
  const legacyHajin = structuredClone(DEMO_SAMPLE_PERSONA);
  delete legacyHajin.character.scenarios;
  assert.equal(getEffectiveScenarios(legacyHajin).length, 3);
  assert.equal(getEffectiveScenarios(legacyHajin)[0].id, "hajin-rain-umbrella");

  const legacyCustom = structuredClone(DEMO_SAMPLE_PERSONA);
  legacyCustom.character.name = "서유진";
  delete legacyCustom.character.scenarios;
  const customScenarios = getEffectiveScenarios(legacyCustom);
  assert.equal(customScenarios.length, 3);
  assert.ok(customScenarios[0].openingMessage.includes("서유진"));

  const fallbackChips = getFallbackContinuationChips(legacyCustom, null, [
    { id: "m1", role: "assistant", content: "안녕" },
    { id: "m2", role: "user", content: "반가워" },
    { id: "m3", role: "assistant", content: "오랜만이야" },
  ]);
  assert.equal(fallbackChips.length, 3);
});

const { bookmarkMoment } = require('../lib/play.ts');
test('quick bookmark preserves the real exchange, deduplicates and survives recovery', () => {
  const state = emptyStudio();
  state.persona = structuredClone(DEMO_SAMPLE_PERSONA);
  state.messages = [
    { id: 'u', role: 'user', content: '우산 있어?' },
    { id: 'a', role: 'assistant', content: '[MOOD:warm|AFFECTION:+1]\n같이 쓰면 되지.', status: 'complete' },
  ];
  const next = bookmarkMoment(state, 'a');
  assert.equal(state.cards.length, 0);
  assert.equal(next.cards.length, 1);
  assert.deepEqual(next.cards[0].sourceMessageIds, ['u', 'a']);
  assert.deepEqual(next.cards[0].sourceMessagesSnapshot, state.messages);
  assert.equal(next.cards[0].imageStatus, 'idle');
  assert.equal(bookmarkMoment(next, 'a'), next);
  assert.equal(recoverStudio(next).cards.length, 1);
  state.messages[1].content = 'changed';
  assert.notEqual(next.cards[0].sourceMessagesSnapshot[1].content, 'changed');
});
test('quick bookmark rejects missing, user, empty and unfinished messages', () => {
  const state = emptyStudio();
  state.persona = structuredClone(DEMO_SAMPLE_PERSONA);
  state.messages = [
    { id: 'u', role: 'user', content: 'hello' },
    { id: 's', role: 'assistant', content: 'partial', status: 'streaming' },
    { id: 'i', role: 'assistant', content: 'partial', status: 'interrupted' },
    { id: 'e', role: 'assistant', content: '', status: 'complete' },
  ];
  for (const id of ['missing', 'u', 's', 'i', 'e']) assert.equal(bookmarkMoment(state, id), state);
});

const {
  advanceRomancePhase,
  beginRomance,
  buildDemoReply,
  closeChapter,
  completeTurns,
  confirmAppointmentPromise,
  CONTRACT_BLIND_DATE_CONTENT,
  deferMeeting,
  describeVenueScene,
  detectConversationAtmosphere,
  detectMeetingContext,
  extractMentionedAppointment,
  getAppointmentOptions,
  getContractMemoLines,
  isDecisionReady,
  isExplicitFarewellInput,
  nextChapter,
  romanceInstruction,
  splitMessageBubbles,
  startArrangingMeeting,
  storyLimit,
} = require('../lib/romance.ts');
function romanceFixture(mode = 'demo') {
  const s = beginRomance(emptyStudio(), 'contract', mode);
  const count = storyLimit(s.story);
  for (let i = 0; i < count; i++) {
    s.messages.push(
      { id: `u${i}`, role: 'user', content: `나의 말 ${i}`, status: 'complete' },
      { id: `a${i}`, role: 'assistant', content: `상대의 말 ${i}`, status: 'complete' },
    );
  }
  s.story.phase = 'invitation';
  return s;
}
test('romance: choice is unavailable until invitation phase and while streaming', () => {
  const s = beginRomance(emptyStudio(), 'contract', 'demo');
  assert.equal(isDecisionReady(s.story, s.messages), false);
  assert.equal(closeChapter(s, 'part'), s);
  const ready = romanceFixture('demo');
  assert.equal(isDecisionReady(ready.story, ready.messages), true);
  ready.messages.push({ id: 'stream', role: 'assistant', content: 'partial', status: 'streaming' });
  assert.equal(closeChapter(ready, 'meet'), ready);
  assert.equal(completeTurns(ready.messages), 4);
});
test('romance: farewell finishes one chapter, stays unrevealed and cannot continue', () => {
  const s = romanceFixture();
  const done = closeChapter(s, 'part');
  assert.equal(done.story.status, 'ended');
  assert.equal(done.story.revealed, false);
  assert.equal(done.story.chapters.length, 1);
  assert.equal(done.story.chapters[0].novel.epilogueTeaser, '');
  assert.equal(done.story.chapters[0].novelPolished, false);
  assert.equal(nextChapter(done), done);
  assert.equal(closeChapter(done, 'meet'), done);
  assert.equal(recoverStudio(done).story.status, 'ended');
  assert.equal(s.story.chapters.length, 0);
});
test('romance: meeting reveals portrait, keeps chapter and continues with clean turn count', () => {
  const first = closeChapter(romanceFixture('live'), 'meet');
  const next = nextChapter(first);
  assert.equal(first.story.revealed, true);
  assert.equal(next.story.episode, 2);
  assert.equal(next.story.chapters.length, 1);
  assert.equal(completeTurns(next.messages), 0);
  assert.equal(next.story.status, 'writing');
  assert.deepEqual(next.story.chapters[0].messages, first.messages);
});
test('romance: new story archives prior ending and legacy backups stay compatible', () => {
  const legacy = emptyStudio();
  assert.equal(recoverStudio(legacy).story, undefined);
  const old = closeChapter(romanceFixture(), 'part');
  const next = beginRomance(old, 'contract', 'live');
  assert.equal(next.storyArchive.length, 1);
  assert.equal(next.storyArchive[0].story.status, 'ended');
  assert.notEqual(next.sessionId, old.sessionId);
  assert.equal(recoverStudio(next).storyArchive.length, 1);
  assert.match(romanceInstruction(1, false, 0, 'a remembered fact'), /a remembered fact/);
});
test('romance: ZIP roundtrip retains choices, chapters, phase, and archived stories', async () => {
  const state = beginRomance(closeChapter(romanceFixture(), 'part'), 'contract', 'demo');
  const portable = JSON.parse(JSON.stringify(state).replaceAll('/sample-character.webp', 'data:image/png;base64,AQID'));
  const packed = await bundleMedia(portable);
  const restored = await restoreManifest(packed.manifest, packed.files);
  const result = recoverStudio(restored);
  assert.equal(result.storyArchive[0].story.chapters[0].decision, 'part');
  assert.equal(result.story.mode, 'demo');
  assert.equal(result.story.phase, 'opening');
});

test('v2 spec: flagship contract blind-date content has consistent tags and natural 2-bubble opening', () => {
  assert.equal(CONTRACT_BLIND_DATE_CONTENT.title, '이 맞선, 같이 망칠래요?');
  assert.deepEqual([...CONTRACT_BLIND_DATE_CONTENT.publicTags], ['계약관계', '맞선', '능글남']);
  const s = beginRomance(emptyStudio(), 'contract', 'demo');
  assert.equal(s.story.phase, 'opening');
  assert.equal(s.story.relationNotes.contractStatus, 'proposed');
  const bubbles = splitMessageBubbles(s.messages[0].content);
  assert.equal(bubbles.length, 2);
  assert.ok(!s.messages[0].content.includes('도착했다'));
  assert.ok(!s.messages[0].content.includes('말줄임표'));
});

test('v2 spec: [BEAT:] streaming metadata is completely hidden at every character slice', () => {
  const full = '좋아요, 계약서 없이 얘기해보죠.\n[BEAT: phase:negotiation | stance:playful | fact:계약 제안에 장난으로 응수함]';
  for (let i = 1; i <= full.length; i++) {
    const parsed = parseAssistantMessage(full.slice(0, i));
    assert.ok(!parsed.cleanText.includes('[BEAT'), `leaked at slice ${i}: ${parsed.cleanText}`);
    assert.ok(!parsed.cleanText.includes('phase:'), `leaked phase at slice ${i}`);
  }
  const finalParsed = parseAssistantMessage(full);
  assert.equal(finalParsed.cleanText, '좋아요, 계약서 없이 얘기해보죠.');
  assert.equal(finalParsed.beatMeta.phase, 'negotiation');
  assert.equal(finalParsed.beatMeta.stance, 'playful');
  assert.equal(finalParsed.beatMeta.fact, '계약 제안에 장난으로 응수함');
});

test('open story: demo actions lead to different persistent situations without a forced invitation', () => {
  const base = beginRomance(emptyStudio(), 'contract', 'demo');
  const inputs = ['좋아요. 서로 최악의 맞선 상대 연기해요.', '싫은데요. 저는 제대로 만나러 왔어요.', '맞선은 됐고 오늘 너무 힘들었어요.'];
  const results = inputs.map((text) => {
    const reply = buildDemoReply(base.story, 30, text, base.messages);
    return advanceRomancePhase(base, 'u', 'a', reply);
  });
  assert.equal(results[0].story.relationNotes.contractStatus, 'agreed');
  assert.equal(results[0].story.relationNotes.plans.length, 1);
  assert.equal(results[1].story.relationNotes.contractStatus, 'withdrawn');
  assert.deepEqual(results[1].story.relationNotes.plans, []);
  assert.ok(results[2].story.relationNotes.openThreads.includes('사용자가 꺼낸 오늘의 이야기'));
  for (const state of results) assert.equal(isDecisionReady(state.story, state.messages), false);
});

test('v2 spec: defer keeps conversation open without rejection, and explicit farewell ends cleanly', () => {
  const ready = romanceFixture('demo');
  const deferred = deferMeeting(ready);
  assert.equal(deferred.story.status, 'writing');
  assert.equal(deferred.story.phase, 'defer');
  assert.equal(deferred.story.revealed, false);
  assert.equal(isDecisionReady(deferred.story, deferred.messages), false);

  // Explicit farewell input is recognized and allowed early
  assert.equal(isExplicitFarewellInput('만나고 싶지 않아요'), true);
  assert.equal(isExplicitFarewellInput('그만할게요, 여기까지 해요'), true);
  assert.equal(isExplicitFarewellInput('커피 좋아해요'), false);

  const early = beginRomance(emptyStudio(), 'contract', 'demo');
  const endedEarly = closeChapter(early, 'part', undefined, { explicitEarlyFarewell: true });
  assert.equal(endedEarly.story.status, 'ended');
  assert.equal(endedEarly.story.revealed, false);
  assert.equal(endedEarly.story.chapters[0].novel.epilogueTeaser, '');
});

test('next-you spec: 429 quota error maps to QUOTA_EXCEEDED status cleanly', async () => {
  const { apiError } = require('../lib/aiServer.ts');
  const res = apiError(new Error('429 RESOURCE_EXHAUSTED: You exceeded your current quota'));
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.code, 'QUOTA_EXCEEDED');
  assert.match(body.error, /한도/);
});

test('v2 spec: meeting flows arranging -> promised (still unrevealed) -> reveal at venue -> ch2 keeps place', () => {
  const ready = romanceFixture('demo');
  const arranging = startArrangingMeeting(ready);
  assert.equal(arranging.story.status, 'arranging');
  assert.equal(arranging.story.phase, 'planning');
  assert.equal(arranging.story.revealed, false);

  const appt = { when: '금요일 저녁 7시', where: '2층 창가 조용한 카페' };
  const promised = confirmAppointmentPromise(arranging, appt);
  assert.equal(promised.story.status, 'promised');
  assert.equal(promised.story.phase, 'promised');
  assert.equal(promised.story.revealed, false);
  assert.deepEqual(promised.story.appointment, { ...appt, context: 'cafe' });

  const met = closeChapter(promised, 'meet', appt);
  assert.equal(met.story.status, 'meeting');
  assert.equal(met.story.revealed, true);
  assert.deepEqual(met.story.appointment, { ...appt, context: 'cafe' });
  assert.deepEqual(met.story.chapters[0].appointment, { ...appt, context: 'cafe' });
  assert.ok(met.story.chapters[0].messages.length > promised.messages.length);

  const ch2 = nextChapter(met);
  assert.equal(ch2.story.episode, 2);
  assert.ok(ch2.messages[0].content.includes(appt.where));

  // Changing mind during arranging or promised to farewell stays unrevealed and ends cleanly
  const parted = closeChapter(promised, 'part');
  assert.equal(parted.story.status, 'ended');
  assert.equal(parted.story.revealed, false);
  assert.equal(parted.story.chapters[0].novel.epilogueTeaser, '');
});

test('next-you spec: romance instruction includes contract sheet, anti-fabrication, and forbids UI narration', () => {
  const prompt = romanceInstruction(1, false, 0, '', 'contract');
  assert.ok(prompt.includes('허점'));
  assert.ok(prompt.includes('취향'));
  assert.ok(prompt.includes('말줄임표가 나타났다'));
  assert.ok(prompt.includes('얼굴을 모르는'));
  assert.ok(prompt.includes('지어내지 않는다'));
  assert.ok(prompt.includes('[BEAT:'));
});

test('next-you spec: bookshelf removes raw transcript UI while keeping messages internally', () => {
  const uiSource = fs.readFileSync(
    path.join(__dirname, '..', 'components', 'NextYouApp.tsx'),
    'utf8',
  );
  assert.ok(!uiSource.includes('대화 원문 보기'));
  assert.ok(uiSource.includes('CONTRACT_BLIND_DATE_CONTENT.title'));
  assert.ok(uiSource.includes('약속 정하기'));
  assert.ok(uiSource.includes('조금 더 이야기하고 싶어요.'));
  assert.ok(uiSource.includes('우리 이야기는 여기까지 할게요.'));
  const done = closeChapter(romanceFixture('demo'), 'part');
  assert.ok(done.story.chapters[0].messages.length >= 8);
});

test('next-you spec: tense/argued ending adapts farewell, clarification meetup, and omits fake discussed-place preset', () => {
  const s = romanceFixture('demo');
  s.messages.push(
    { id: 'u-fight', role: 'user', content: '솔직히 서로 잘 안 맞는 것 같아요.', status: 'complete' },
    { id: 'a-fight', role: 'assistant', content: '맞아요, 서로 안 보는 게 좋겠네요.', status: 'complete' },
  );
  assert.equal(detectConversationAtmosphere(s.messages), 'tense');
  assert.equal(extractMentionedAppointment(s.messages), null);
  const opts = getAppointmentOptions(s.messages, 'tense');
  assert.ok(opts.every((o) => o.id !== 'mentioned-in-chat'));

  // Choosing farewell after arguing avoids fake cheerful gratitude
  const ended = closeChapter(s, 'part');
  assert.equal(ended.story.atmosphere, 'tense');
  assert.equal(ended.story.chapters[0].novel.episodeTitle, '엇갈린 마지막 문장');
  assert.ok(!ended.messages.at(-1).content.includes('오래 기억날 것 같아요'));

  // Choosing to meet after arguing frames it as clearing up a misunderstanding, not a cheerful date
  const arranging = startArrangingMeeting(s);
  assert.equal(arranging.story.atmosphere, 'tense');
  assert.ok(arranging.messages.at(-2).content.includes('맞선'));
  assert.ok(!arranging.messages.at(-1).content.includes('의외네요'));

  // When a place IS mentioned in chat, extractMentionedAppointment detects it
  const withPlace = [
    ...s.messages,
    { id: 'u-p', role: 'user', content: '금요일 저녁에 역 앞 레코드 카페에서 잠깐 볼까요?', status: 'complete' },
  ];
  const mentioned = extractMentionedAppointment(withPlace);
  assert.ok(mentioned);
  assert.ok(mentioned.where.includes('레코드 카페'));
});

test('next-you spec: shifting from coffee to dinner updates appointment presets to meal venues', () => {
  const s = romanceFixture('demo');
  s.messages.push(
    { id: 'u-c', role: 'user', content: '원래 커피 좋아해요.', status: 'complete' },
    { id: 'a-c', role: 'assistant', content: '저도 아메리카노 좋아하는데, 저녁 시간이면 아예 식사하는 게 낫지 않을까요?', status: 'complete' },
    { id: 'u-m', role: 'user', content: '좋아요, 저녁에 같이 파스타 먹어요!', status: 'complete' },
  );
  assert.equal(detectMeetingContext(s.messages), 'meal');
  const opts = getAppointmentOptions(s.messages, 'warm');
  assert.ok(opts.some((o) => o.where.includes('식당') || o.where.includes('레스토랑')));
  assert.ok(opts.every((o) => !o.where.includes('레코드 카페')));

  const arranging = startArrangingMeeting(s);
  assert.ok(arranging.messages.at(-2).content.includes('식사'));
  assert.ok(arranging.messages.at(-1).content.includes('식사'));

  const mealVenue = describeVenueScene(
    { when: '오늘 저녁 7시', where: '조용한 골목 작은 식당', context: 'meal' },
    'warm',
    'meal',
  );
  const walkVenue = describeVenueScene(
    { when: '오늘 밤 8시', where: '강변 산책로', context: 'walk' },
    'warm',
    'walk',
  );
  assert.ok(mealVenue.waitingNarration.includes('음식 향'));
  assert.ok(mealVenue.arrivalGreeting.includes('메뉴'));
  assert.ok(mealVenue.illustrationPrompt.includes('restaurant'));
  assert.ok(walkVenue.waitingNarration.includes('바람'));
  assert.notEqual(mealVenue.auraClass, walkVenue.auraClass);
});


test('open story: 30 turns, missing metadata and legacy phases never force a plot or meeting', () => {
  for (const phase of ['opening', 'negotiation', 'incident', 'reaction', undefined]) {
    const s = romanceFixture('live');
    s.story.phase = phase;
    for (let i = 0; i < 30; i++) s.messages.push({ id: `extra${i}`, role: 'user', content: '다른 이야기를 해요.', status: 'complete' }, {id: `answer${i}`, role: 'assistant', content: '좋아요.', status: 'complete'});
    const next = advanceRomancePhase(s, 'extra29', 'answer29', {});
    assert.equal(next.story.phase, 'conversation');
    assert.equal(isDecisionReady(next.story, next.messages), false);
    assert.equal(startArrangingMeeting(next).story.status, 'arranging');
    assert.equal(closeChapter(next, 'meet'), next);
  }
});

test('open story: deferral persists across topic changes and ignores unsolicited repeated invitations', () => {
  let s = deferMeeting(romanceFixture());
  for (let i = 0; i < 8; i++) {
    s.messages.push({id: `d${i}`, role:'user', content:'영화 이야기해요.', status:'complete'});
    s = advanceRomancePhase(s, `d${i}`, 'a', {nextPhase:'invitation'});
    assert.equal(s.story.phase, 'defer');
  }
  s.messages.push({id:'proposal',role:'user',content:'우리 만나볼까요?',status:'complete'});
  s = advanceRomancePhase(s, 'proposal', 'a', {nextPhase:'invitation'});
  assert.equal(isDecisionReady(s.story,s.messages),true);
  const changed = advanceRomancePhase(s,'proposal','a',{nextPhase:'conversation'});
  assert.equal(changed.story.phase,'conversation');
});

test('open story: combined suggestions and memory metadata stay hidden throughout streaming', () => {
  const raw = '어떤 방법이 좋을까요?\n[NEXT: 같이 정해요 | 다른 방법은요? | 오늘 이야기부터 할게요]\n[BEAT: phase:conversation | plan:함께 답을 정하기 | thread:아직 정하지 않은 답 | resolved:이전 고민 | contract:agreed | fact:계획에 동의함]';
  for(let i=raw.indexOf('[');i<=raw.length;i++) {
    const parsed=parseAssistantMessage(raw.slice(0,i));
    assert.equal(parsed.cleanText,'어떤 방법이 좋을까요?');
  }
  const parsed=parseAssistantMessage(raw);
  assert.equal(parsed.nextChoices.length,3);
  let s=beginRomance(emptyStudio(),'contract','live');
  s.story.relationNotes.openThreads=['이전 고민'];
  s=advanceRomancePhase(s,'u','a',{plan:parsed.beatMeta.plan,thread:parsed.beatMeta.thread,resolved:parsed.beatMeta.resolved});
  assert.deepEqual(s.story.relationNotes.openThreads,['아직 정하지 않은 답']);
  assert.deepEqual(s.story.relationNotes.plans,['함께 답을 정하기']);
  assert.ok(romanceInstruction(1,false,25,'','contract',undefined,'conversation',s.story.relationNotes).includes('아직 정하지 않은 답'));
});

test('open story: saving an unfinished chapter invents no farewell or meeting and survives backup/resume', async () => {
  let s=beginRomance(emptyStudio(),'contract','demo');
  assert.equal(closeChapter(s,'pause'),s);
  s.messages.push({id:'u',role:'user',content:'오늘은 힘들었어요.',status:'complete'}, {id:'a',role:'assistant',content:'무슨 일이 있었어요?',status:'complete'});
  s.story.relationNotes.plans=['내일 이야기 이어가기'];
  s.story.relationNotes.openThreads=['오늘 있었던 일'];
  const saved=closeChapter(s,'pause');
  assert.equal(saved.story.status,'paused');
  assert.equal(saved.story.revealed,false);
  assert.deepEqual(saved.messages,s.messages);
  assert.equal(saved.story.chapters[0].decision,'pause');
  assert.ok(!saved.novel.scenes[0].paragraphs.join(' ').includes('직접 보고 싶은 마음'));
  const portable=JSON.parse(JSON.stringify(saved).replaceAll('/sample-character.webp','data:image/png;base64,AQID'));
  const packed=await bundleMedia(portable);
  const restored=recoverStudio(await restoreManifest(packed.manifest,packed.files));
  assert.equal(restored.story.status,'paused');
  const resumed=nextChapter(restored);
  assert.equal(resumed.story.status,'writing');
  assert.equal(resumed.story.episode,2);
  assert.equal(resumed.story.revealed,false);
  assert.deepEqual(resumed.story.relationNotes.openThreads,['오늘 있었던 일']);
  assert.ok(!resumed.messages[0].content.includes('마주 앉'));
});


const {validateDecision, serializeDirectedReply} = require('../lib/dialogueDirector.ts');
test('director: assistant-only proposals cannot become agreements; snapshot replaces stale plans', () => {
  let s=beginRomance(emptyStudio(),'contract','live');
  s.story.relationNotes.plans=['취향이 다른 척하기'];
  const notes={...s.story.relationNotes, commitments:[
    {text:'아메리카노 마시기',status:'agreed',evidence:'아메리카노 마시죠'},
    {text:'솔직하게 말하기',status:'agreed',evidence:'솔직하게 말해요'},
    {text:'취향이 다른 척하기',status:'cancelled',evidence:'연기는 싫어요'},
  ], boundaries:['거짓말하지 않기'], responsePreferences:['해결책보다 경청'], meetingPreference:'deferred'};
  const decision=validateDecision({notes,meetingIntent:'none',focus:'솔직히 말하기'},[{role:'user',content:'연기는 싫어요. 솔직하게 말해요.'},{role:'assistant',content:'아메리카노 마시죠'}], {...s.story.relationNotes, meetingPreference:'deferred'});
  assert.deepEqual(decision.notes.plans,['솔직하게 말하기']);
  assert.equal(decision.meetingIntent,'deferred');
  const raw=serializeDirectedReply({reply:'연기는 접고 솔직하게 말해요.',choices:['좋아요','다른 얘기해요']},decision);
  for(let i=raw.indexOf('[');i<=raw.length;i++) assert.equal(parseAssistantMessage(raw.slice(0,i)).cleanText,'연기는 접고 솔직하게 말해요.');
  const meta=parseAssistantMessage(raw).beatMeta;
  const updated=advanceRomancePhase(s,'u','a',{nextPhase:meta.phase,notes:JSON.parse(decodeURIComponent(meta.state))});
  assert.deepEqual(updated.story.relationNotes.plans,['솔직하게 말하기']);
  assert.deepEqual(updated.story.relationNotes.responsePreferences,['해결책보다 경청']);
  assert.equal(recoverStudio(updated).story.relationNotes.meetingPreference,'deferred');
});

test('director: explicit plan replacement cancels old agreements and cannot trigger a meeting', () => {
  const previous={contractStatus:'agreed',userStance:'playful',boundaries:[],tastes:[],highlights:[],commitments:[{text:'최악의 상대 연기',status:'agreed',evidence:'서로 연기해요'}]};
  const messages=[{role:'user',content:'서로 연기해요'},{role:'assistant',content:'좋아요'},{role:'user',content:'아니요, 그런 연기 말고 그냥 솔직하게 말해요.'}];
  const result=validateDecision({notes:previous,meetingIntent:'requested',focus:'계획 수정'},messages,previous);
  assert.equal(result.notes.commitments[0].status,'cancelled');
  assert.deepEqual(result.notes.plans,[]);
  assert.equal(result.meetingIntent,'none');
});

test('director: typed boundaries and listening preferences survive incomplete model extraction', () => {
  const notes={contractStatus:'withdrawn',userStance:'guarded',boundaries:[],tastes:[],highlights:[]};
  const result=validateDecision({notes,meetingIntent:'none',focus:'대화'},[{role:'user',content:'아직은 메시지로만 이야기하고 싶어요. 해결책 말고 그냥 들어주세요.'}]);
  assert.equal(result.meetingIntent,'deferred');
  assert.equal(result.notes.meetingPreference,'deferred');
  assert.equal(result.notes.responsePreferences.length,1);
  assert.equal(result.notes.boundaries.length,1);
});


test('director: ordinary planning is neither a meeting request nor a deferral', () => {
  const notes={contractStatus:'proposed',userStance:'playful',boundaries:[],tastes:[],highlights:[],meetingPreference:'deferred'};
  const result=validateDecision({notes,meetingIntent:'deferred',focus:'작전'},[{role:'user',content:'좋아요. 서로 최악의 맞선 상대 연기해요.'}]);
  assert.equal(result.meetingIntent,'none');
  assert.equal(result.notes.meetingPreference,'open');
  const requested=validateDecision({notes,meetingIntent:'requested',focus:'만남'},[{role:'user',content:'우리 만나볼까요?'}],{...notes,meetingPreference:'deferred'});
  assert.equal(requested.meetingIntent,'requested');
  assert.equal(requested.notes.meetingPreference,'open');
});


test('director: instructions cannot invent a cancelled plan in a new conversation', () => {
  const notes={contractStatus:'proposed',userStance:'guarded',boundaries:[],tastes:[],highlights:[],commitments:[{text:'대화에 없던 연기 작전',status:'cancelled',evidence:'오늘 힘들어요'}]};
  const result=validateDecision({notes,meetingIntent:'none',focus:'경청'},[{role:'user',content:'오늘 힘들어요'}]);
  assert.deepEqual(result.notes.commitments,[]);
});

const {applyTurnMemory}=require('../lib/turnMemory.ts');
test('source memory: topic shift preserves contract and records words without rejection paraphrase',()=>{
 const text='맞선은 됐고 오늘 힘들어요. 회사에서 제 성과를 다른 사람이 가져갔어요.';
 const decision=applyTurnMemory({updates:[{kind:'topic',quote:'맞선은 됐고 오늘 힘들어요.'},{kind:'fact',quote:'회사에서 제 성과를 다른 사람이 가져갔어요.'}],meetingIntent:'deferred',focus:'경청'},[{role:'user',content:text}]);
 assert.equal(decision.notes.contractStatus,'proposed');
 assert.equal(decision.meetingIntent,'none');
 assert.deepEqual(decision.notes.commitments,[]);
 assert.ok(decision.notes.highlights.every(item=>text.includes(item.replace('사용자: ',''))));
});
test('source memory: listening and boundaries never become plans even when mislabeled',()=>{
 const text='해결책 말고 그냥 들어주세요. 상대 흉보는 거짓말은 하지 말아요.';
 const decision=applyTurnMemory({updates:[{kind:'plan',quote:'해결책 말고 그냥 들어주세요.'},{kind:'plan',quote:'상대 흉보는 거짓말은 하지 말아요.'},{kind:'fact',quote:'사용자는 맞선을 거절했다'}],meetingIntent:'none',focus:'경청'},[{role:'user',content:text}]);
 assert.deepEqual(decision.notes.commitments,[]);
 assert.equal(decision.notes.responsePreferences.length,1);
 assert.equal(decision.notes.boundaries.length,1);
 assert.deepEqual(decision.notes.highlights,[]);
});
test('source memory: plan replacement leaves independent boundaries intact',()=>{
 let s=applyTurnMemory({updates:[{kind:'plan',quote:'서로 최악의 맞선 상대 연기해요.'},{kind:'boundary',quote:'거짓말은 하지 말아요.'}],meetingIntent:'none',focus:'작전'},[{role:'user',content:'서로 최악의 맞선 상대 연기해요. 거짓말은 하지 말아요.'}]);
 assert.equal(s.notes.commitments.length,1);
 s=applyTurnMemory({updates:[{kind:'plan',quote:'솔직히 말해요.'}],meetingIntent:'none',focus:'계획 변경'},[{role:'user',content:'아니요, 연기 말고 그냥 솔직히 말해요.'}],s.notes);
 assert.equal(s.notes.commitments[0].status,'cancelled');
 assert.deepEqual(s.notes.boundaries,['거짓말은 하지 말아요.']);
 assert.equal(s.notes.commitments[1].text,'솔직히 말해요.');
 assert.equal(s.notes.commitments[1].status,'proposed');
});
test('source memory: legacy non-plan records are removed and explicit rejection still works',()=>{
 const previous={contractStatus:'proposed',userStance:'unknown',boundaries:['거짓말하지 않기'],tastes:[],highlights:['사용자가 거절함'],commitments:[{text:'그냥 들어주세요',status:'proposed',evidence:'그냥 들어주세요'}]};
 const decision=applyTurnMemory({updates:[],meetingIntent:'none',focus:'거절 존중'},[{role:'user',content:'그 계약은 하지 않을래요.'}],previous);
 assert.equal(decision.notes.contractStatus,'withdrawn');
 assert.deepEqual(decision.notes.commitments,[]);
 assert.deepEqual(decision.notes.highlights,[]);
 assert.deepEqual(decision.notes.boundaries,['거짓말하지 않기','그 계약은 하지 않을래요.']);
});


test('source memory: a question about the other person is not a user taste',()=>{
 const decision=applyTurnMemory({updates:[{kind:'taste',quote:'좋아하는 영화 있어요?'},{kind:'preference',quote:'아직은 메시지로만 이야기하고 싶어요.'}],meetingIntent:'none',focus:'영화'},[{role:'user',content:'아직은 메시지로만 이야기하고 싶어요. 좋아하는 영화 있어요?'}]);
 assert.deepEqual(decision.notes.tastes,[]);
 assert.deepEqual(decision.notes.responsePreferences,[]);
 assert.deepEqual(decision.notes.boundaries,['아직은 메시지로만 이야기하고 싶어요.']);
});


test('source memory: model null target is optional and duplicate punctuation is ignored',()=>{
 const decision=applyTurnMemory({updates:[{kind:'preference',quote:'그냥 들어주세요',target:null}],meetingIntent:'none',focus:'경청'},[{role:'user',content:'그냥 들어주세요.'}]);
 assert.equal(decision.notes.responsePreferences.length,1);
});

const {reconcileContract,explicitlyEndsContract,transcriptStatements}=require('../lib/contractLifecycle.ts');
test('chapter 2: explicit personal meeting ends the old contract and only cancels its plans',()=>{
 const notes={contractStatus:'agreed',userStance:'supportive',boundaries:['거짓말하지 않기'],tastes:[],highlights:[],commitments:[{text:'맞선에서 친구처럼 선 긋기',status:'agreed',evidence:'좋아요'},{text:'책 돌려주기',status:'agreed',evidence:'돌려줘요'}],plans:['맞선에서 친구처럼 선 긋기','책 돌려주기']};
 const next=reconcileContract(notes,[{role:'user',content:'계약 말고, 우리로 만나봐요.'}]);
 assert.equal(next.contractStatus,'ended');
 assert.equal(next.commitments[0].status,'cancelled');
 assert.equal(next.commitments[1].status,'agreed');
 assert.deepEqual(next.boundaries,notes.boundaries);
 assert.deepEqual(next.plans,['책 돌려주기']);
 assert.equal(notes.contractStatus,'agreed');
});
test('chapter 2: a meeting alone or a quoted recall question does not end the contract',()=>{
 assert.equal(explicitlyEndsContract('마지막에 제가 계약 말고 뭐라고 했는지 기억해요?'),false);
 assert.equal(explicitlyEndsContract('내일 만나서 계약 이야기를 해요.'),false);
 assert.equal(explicitlyEndsContract('계약 말고 다른 이야기 좀 해요.'),false);
 assert.equal(explicitlyEndsContract('계약은 접지 말고 그대로 해요.'),false);
 assert.equal(explicitlyEndsContract('지금은 맞선을 망치는 연기 말고 그냥 이야기하고 싶어요.'),true);
});
test('chapter 2: legacy chapter transition and archived transcript repair preserve the appointment',()=>{
 let s=romanceFixture('live');
 s.messages.push({id:'end-contract',role:'user',content:'계약 말고, 우리로 만나봐요.',status:'complete'});
 const appointment={when:'이번 주말 오후 4시',where:'골목 안쪽 작은 레코드 카페',context:'cafe'};
 s=closeChapter(s,'meet',appointment);
 s.story.relationNotes.contractStatus='agreed';
 const next=nextChapter(s);
 assert.equal(next.story.relationNotes.contractStatus,'ended');
 assert.deepEqual(next.story.appointment,appointment);
 const transcript='assistant: 만나볼까요?\nuser: 계약 말고, 우리로 만나봐요.\nassistant: 좋아요.\nuser: 주말에 봐요.';
 const statements=transcriptStatements(transcript);
 assert.equal(statements.length,4);
 assert.equal(reconcileContract(s.story.relationNotes,statements).contractStatus,'ended');
});

test('chapter 2: recalling a closed contract cannot change ended back to withdrawn',()=>{
 const notes={contractStatus:'ended',userStance:'supportive',boundaries:[],tastes:[],highlights:[]};
 const result=applyTurnMemory({updates:[],meetingIntent:'none',focus:'기억 확인'},[{role:'user',content:'우리 계약은 하지 않기로 했죠?'}],notes);
 assert.equal(result.notes.contractStatus,'ended');
});

const {DialogueReplySchema,applyReplyAcceptance}=require('../lib/dialogueDirector.ts');
test('free conversation: character acceptance confirms only the exact user proposal',()=>{
 const text='서로 좋아하는 노래를 한 곡씩 추천하기로 해요.';
 const d=applyTurnMemory({updates:[{kind:'plan',quote:text},{kind:'fact',quote:'저는 가사 없는 피아노곡을 골라올게요.'}],meetingIntent:'none',focus:'음악'},[{role:'user',content:text+' 저는 가사 없는 피아노곡을 골라올게요.'}]);
 const reply=DialogueReplySchema.parse({reply:'저도 한 곡 골라올게요.',acceptedPlans:[{target:text,quote:'저도 한 곡 골라올게요.'}]});
 const final=applyReplyAcceptance(reply,d);
 assert.equal(d.notes.commitments[0].status,'proposed');
 assert.equal(final.notes.commitments[0].status,'agreed');
 assert.deepEqual(final.notes.plans,[text]);
 assert.deepEqual(final.notes.sourceFacts,['저는 가사 없는 피아노곡을 골라올게요.']);
 const raw=serializeDirectedReply(reply,final);
 assert.ok(!raw.includes('[NEXT'));
 assert.deepEqual(parseAssistantMessage(raw).nextChoices,[]);
 const next=applyTurnMemory({updates:[],meetingIntent:'none',focus:'다른 화제'},[{role:'user',content:'산책 이야기를 할까요?'}],final.notes);
 assert.deepEqual(next.notes.plans,[text]);
});
test('free conversation: fabricated, conditional or cancelled acceptances cannot become agreements',()=>{
 const notes={contractStatus:'ended',userStance:'unknown',boundaries:[],tastes:[],highlights:[],commitments:[{text:'서로 노래 추천하기로 해요.',status:'proposed',evidence:'서로 노래 추천하기로 해요.'},{text:'맞선에서 연기해요.',status:'cancelled',evidence:'연기해요.'}]};
 for(const reply of [
 {reply:'생각해 볼게요.',acceptedPlans:[{target:notes.commitments[0].text,quote:'좋아요.'}]},
 {reply:'좋아요. 대신 둘 다 피아노곡으로 하죠.',acceptedPlans:[{target:'둘 다 피아노곡으로 하죠.',quote:'좋아요.'}]},
 {reply:'대신 피아노곡이라면 좋아요.',acceptedPlans:[{target:notes.commitments[0].text,quote:'대신 피아노곡이라면 좋아요.'}]},
 {reply:'좋아요.',acceptedPlans:[{target:notes.commitments[1].text,quote:'좋아요.'}]},
 ]){
 const final=applyReplyAcceptance(reply,{notes,meetingIntent:'none',focus:'음악',planChange:'keep'});
 assert.deepEqual(final.notes.commitments,notes.commitments);
 assert.deepEqual(final.notes.plans,[]);
 }
});

test('reply guard: repair immediate music deferral and name reversal, respect topic changes',()=>{
 const {replyRepairReasons}=require('../lib/dialogueDirector.ts');
 const now='지금 같이 들어요. 하진 씨 차례에는 어떤 곡을 들려주고 싶어요?';
 assert.equal(replyRepairReasons('저도 다음에 같이 들을 곡을 한 곡 골라둘게요.',now).length,1);
 assert.deepEqual(replyRepairReasons('저는 쇼팽의 녹턴 2번을 추천할게요. 멜로디가 차분해서 좋아요.',now),[]);
 assert.deepEqual(replyRepairReasons('다음에 골라볼게요. 오늘은 쉬어요.','지금은 음악 말고 쉬고 싶어요.'),[]);
 assert.equal(replyRepairReasons('하진 님이 좋아하신다고 한 적은 없어요.','제 취향을 기억해요?').length,1);
});

test('reply guard: shared plans cannot inherit unagreed dates and recall can keep agreed dates',()=>{
 const {replyRepairReasons}=require('../lib/dialogueDirector.ts');
 const known='이번 주말 오후 4시. 다음에 음악을 들을 때 서로 추천하기로 해요.';
 assert.equal(replyRepairReasons('다음 주말에 들려주실 곡을 기억할게요.','기억해줘요.',known).length,1);
 assert.deepEqual(replyRepairReasons('이번 주말 오후 4시에 만나기로 했었죠.','언제였죠?',known),[]);
 assert.equal(replyRepairReasons('이따가 같이 들어봐요.','지금 어떤 곡을 들려주고 싶어요?').length,1);
});

test('conversation: agreement is not farewell, explicit leaving stays respected through acknowledgments',()=>{
 const {isFarewell,conversationDirection,conversationRepairReasons}=require('../lib/dialogueDirector.ts');
 const user=content=>({role:'user',content});
 for(const t of ['안녕하세요','네','아 .. 그럼 그렇게 하죠','인연을 더 이어가고 싶으세요?']){
 assert.equal(isFarewell(t),false);
 assert.equal(conversationRepairReasons('그럼 이만 갈게요.',[user(t)]).length,1);
 }
 assert.equal(isFarewell('오늘은 여기까지 할게요.'),true);
 const closed=[user('잘가요'),{role:'assistant',content:'편히 쉬세요.'},user('네'),user('넵')];
 assert.match(conversationDirection(closed,false),/짧은 작별/);
 assert.equal(conversationRepairReasons('더 붙잡으시면 못 가요.',closed).length,1);
 assert.deepEqual(conversationRepairReasons('네, 편히 쉬세요.',closed),[]);
 assert.match(conversationDirection([...closed,user('그런데 아직 할 말이 있어요.')],true),/사용자는 아직 대화를 끝내지 않았다/);
});

test('conversation: lead short replies without overriding recall, listening or goodbye',()=>{
 const {needsConversationLead}=require('../lib/dialogueDirector.ts');
 const user=content=>({role:'user',content});
 for(const t of ['안녕하세요','네','아 .. 그럼 그렇게 하죠','뭔가 인연을 더 이어가고 싶으세요?']) assert.equal(needsConversationLead([user(t)]),true);
 for(const t of ['잘가요','우리 약속 기억해요?','그냥 들어줘요','오늘은 그만하고 쉬고 싶어요']) assert.equal(needsConversationLead([user(t)]),false);
 assert.equal(needsConversationLead([user('잘가요'),user('네')]),false);
});

test('farewell: compound goodbyes close one chapter without ending the relationship or losing appointments',()=>{
 const {isFarewell}=require('../lib/conversationFlow.ts');
 for(const t of ['알겠어요. 잘자요','네 내일봐요','안녕히 가세요','좋아요, 그럼 잘 가요.']) assert.equal(isFarewell(t),true,t);
 for(const t of ['잘자요라고 말했죠?','잘자요. 아, 아직 할 말이 있어요','네 그렇게 해요','안녕하세요','내일 봐요?']) assert.equal(isFarewell(t),false,t);
 let s=beginRomance(emptyStudio(),'contract','live');
 s.story.revealed=true;
 s.story.appointment={when:'내일 오후 4시',where:'작은 카페',context:'cafe'};
 s.story.relationNotes.contractStatus='ended';
 s.messages.push({id:'bye-u',role:'user',content:'알겠어요. 잘자요',status:'complete'},{id:'bye-a',role:'assistant',content:'네, 편안한 밤 보내세요.',status:'complete'});
 const paused=advanceRomancePhase(s,'bye-u','bye-a',{});
 assert.equal(paused.story.status,'paused');assert.equal(paused.story.pauseReason,'farewell');
 assert.equal(paused.story.chapters.length,1);assert.equal(paused.messages.length,s.messages.length);
 assert.deepEqual(paused.story.appointment,s.story.appointment);assert.equal(paused.story.relationNotes.contractStatus,'ended');
 assert.equal(advanceRomancePhase(paused,'bye-u','bye-a',{}).story.chapters.length,1);
 const restored=recoverStudio(paused);assert.equal(restored.story.pauseReason,'farewell');
 const next=nextChapter(restored);assert.equal(next.story.episode,2);assert.equal(next.story.status,'writing');
 assert.equal(next.story.revealed,true);assert.equal(next.story.pauseReason,undefined);assert.equal(next.story.chapters.length,1);
 assert.match(next.messages[0].content,/새 메시지/);assert.deepEqual(next.story.appointment,s.story.appointment);
});
test('farewell: interrupted reply and mere agreement do not close the chapter',()=>{
 let s=beginRomance(emptyStudio(),'contract','live');
 s.messages.push({id:'u',role:'user',content:'잘자요',status:'complete'},{id:'a',role:'assistant',content:'네',status:'interrupted'});
 assert.equal(advanceRomancePhase(s,'u','a',{}).story.status,'writing');
 s.messages[s.messages.length-2].content='네 그렇게 해요';s.messages[s.messages.length-1].status='complete';
 assert.equal(advanceRomancePhase(s,'u','a',{}).story.status,'writing');
});

test('farewell: legacy goodbye loop settles once and cannot swallow a reopened topic',()=>{
 const {settleFarewellChapter}=require('../lib/romance.ts');
 let s=beginRomance(emptyStudio(),'contract','live');
 for(const [role,content] of [['user','알겠어요. 잘자요'],['assistant','내일 봬요.'],['user','네 내일봐요'],['assistant','내일 봬요.'],['user','넵'],['assistant','새 식당이 있어요.']])s.messages.push({id:crypto.randomUUID(),role,content,status:'complete'});
 const settled=settleFarewellChapter(s);assert.equal(settled.story.status,'arranging');assert.equal(settled.story.chapters.length,0);assert.equal(settleFarewellChapter(settled),settled);
 s.messages.push({id:'new-u',role:'user',content:'아직 이야기하고 싶어요.',status:'complete'},{id:'new-a',role:'assistant',content:'네, 듣고 있어요.',status:'complete'});
 assert.equal(settleFarewellChapter(s),s);
});

test('scheduled blind date: farewell coordinates the existing date, confirms place, then meets without romance consent',()=>{
 const {canArrangeMeeting}=require('../lib/romance.ts');
 let s=beginRomance(emptyStudio(),'contract','live');
 assert.equal(canArrangeMeeting(s.story,s.messages),true);
 s.story.relationNotes.contractStatus='agreed';
 s.messages.push({id:'bye-u',role:'user',content:'알겠어요. 잘자요',status:'complete'},{id:'bye-a',role:'assistant',content:'네, 내일 봬요.',status:'complete'});
 s=advanceRomancePhase(s,'bye-u','bye-a',{});
 assert.equal(s.story.status,'arranging');assert.equal(s.story.chapters.length,0);assert.equal(s.story.revealed,false);
 s=confirmAppointmentPromise(s,{when:'내일 오후 4시',where:'역 앞 작은 카페',context:'cafe'});
 assert.equal(s.story.status,'promised');assert.equal(s.story.revealed,false);assert.equal(s.story.relationNotes.contractStatus,'agreed');
 assert(!s.messages.some(m=>/계약 말고, 우리|계약서 말고/.test(m.content)));
 s=closeChapter(s,'meet',s.story.appointment);
 assert.equal(s.story.revealed,true);assert.equal(s.story.chapters.length,1);assert.equal(s.story.relationNotes.contractStatus,'agreed');
 const next=nextChapter(s);assert.equal(next.story.episode,2);assert.equal(next.story.appointment.where,'역 앞 작은 카페');assert.equal(next.story.relationNotes.contractStatus,'agreed');
});
test('scheduled blind date: known appointment goes to arrival, explicit deferral still pauses',()=>{
 let s=beginRomance(emptyStudio(),'contract','live');
 s.messages.push({id:'u',role:'user',content:'잘자요',status:'complete'},{id:'a',role:'assistant',content:'네, 잘 자요.',status:'complete'});
 s.story.appointment={when:'내일 오후 4시',where:'역 앞 작은 카페',context:'cafe'};
 assert.equal(advanceRomancePhase(s,'u','a',{}).story.status,'promised');
 s.story.relationNotes.meetingPreference='deferred';
 assert.equal(advanceRomancePhase(s,'u','a',{}).story.status,'paused');
});
test('scheduled blind date: old prematurely closed chapter is coordinated and replaced once on arrival',()=>{
 const {settleFarewellChapter}=require('../lib/romance.ts');
 let s=beginRomance(emptyStudio(),'contract','live');
 s.messages.push({id:'u',role:'user',content:'잘자요',status:'complete'},{id:'a',role:'assistant',content:'잘 자요.',status:'complete'});
 s=closeChapter(s,'pause',undefined,{farewell:true});
 s=settleFarewellChapter(s);assert.equal(s.story.status,'arranging');assert.equal(s.story.episode,1);
 s=confirmAppointmentPromise(s,{when:'내일 오후 4시',where:'역 앞 작은 카페',context:'cafe'});
 s=closeChapter(s,'meet',s.story.appointment);assert.equal(s.story.chapters.length,1);assert.equal(s.story.chapters[0].decision,'meet');
});

test('scheduled blind date: appointment form keeps user venue correction and explicit time',()=>{
 const messages=[{id:'opening',role:'assistant',content:'내일 맞선 상대입니다.',status:'complete'},
 {id:'a',role:'assistant',content:'내일 오후 두 시쯤 홍대 앞 골목 식당은 어떨까요?',status:'complete'},
 {id:'u',role:'user',content:'식당보다는 역 앞 작은 카페가 좋아요. 내일 오후 4시에 거기서 봐요.',status:'complete'},
 {id:'a2',role:'assistant',content:'역 앞 작은 카페가 낫겠네요. 내일 오후 네 시에 뵙겠습니다.',status:'complete'},
 {id:'bye',role:'user',content:'알겠어요. 잘자요',status:'complete'}];
 const appointment=extractMentionedAppointment(messages);
 assert.equal(appointment.where,'역 앞 작은 카페');assert.equal(appointment.when,'내일 오후 4시');
 assert.equal(getAppointmentOptions(messages,'warm')[0].where,'역 앞 작은 카페');
});
