"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  Clapperboard,
  Copy,
  Heart,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  MOOD_META,
  parseAssistantMessage,
  type ChatMessage,
  type MoodKey,
  type Persona,
} from "@/lib/persona";
import {
  DEMO_LOCAL_MAX_TURNS,
  getDemoLocalReply,
  getEffectiveScenarios,
  getFallbackContinuationChips,
  STORY_TWIST_CHIPS,
  type EpisodeScenario,
} from "@/lib/scenarios";
import { useStudio } from "./StudioProvider";
import {
  computeAffection,
  getMoodStats,
  MOOD_EXPRESSION,
  type CardDraft,
} from "@/lib/studio";
import {
  CardRecommendations,
  SceneCardSaveDialog,
  SceneCardLibrary,
} from "./SceneCards";

interface ChatStageProps {
  persona: Persona;
  imageUrl: string;
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  onEditPersona: () => void;
  onGoToNovel: () => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function ChatStage({
  persona,
  imageUrl,
  messages,
  setMessages,
  onEditPersona,
  onGoToNovel,
}: ChatStageProps) {
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const { state, setState, generatingCardIds } = useStudio();
  const [saveTarget, setSaveTarget] = useState<{
    id: string;
    suggested?: CardDraft;
  } | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showScenarioPanel, setShowScenarioPanel] = useState(false);
  const [customScenarioHook, setCustomScenarioHook] = useState("");
  const [demoFinishedNotice, setDemoFinishedNotice] = useState(false);
  const portraitDialog = useRef<HTMLDialogElement>(null);

  const scenarios = useMemo(() => getEffectiveScenarios(persona), [persona]);
  const activeScenario = state.activeScenario ?? null;
  const demoMode = Boolean(state.demoMode);

  const currentMood: MoodKey =
    [...messages]
      .reverse()
      .find((m) => m.mood && m.status !== "interrupted")?.mood ?? "calm";

  // Strictly applies each completed assistant message's affectionDelta at most once by message ID
  const affection = useMemo(() => computeAffection(messages, 35), [messages]);
  const moodStats = useMemo(() => getMoodStats(messages), [messages]);

  const completedUserTurns = useMemo(
    () => messages.filter((m) => m.role === "user").length,
    [messages],
  );

  // Contextual next-turn continuation chips from the latest completed assistant message
  // (with automatic fallback for legacy saved sessions so chips are always usable)
  const continuationChips = useMemo(() => {
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.status !== "interrupted");
    if (!lastAssistant || lastAssistant.status === "streaming") return [];
    if (lastAssistant.nextChoices && lastAssistant.nextChoices.length > 0) {
      return lastAssistant.nextChoices;
    }
    const parsed = parseAssistantMessage(lastAssistant.content);
    if (parsed.nextChoices.length > 0) return parsed.nextChoices;
    return getFallbackContinuationChips(persona, activeScenario, messages);
  }, [messages, activeScenario, persona]);

  const expression = MOOD_EXPRESSION[currentMood];
  const portrait =
    state.expressions[expression]?.image ||
    state.expressions.neutral?.image ||
    imageUrl;

  // Smooth 200ms crossfade portrait layer without flicker
  const [displayPortrait, setDisplayPortrait] = useState(portrait);
  const [prevPortrait, setPrevPortrait] = useState<string | null>(null);
  const [fadeInActive, setFadeInActive] = useState(true);

  useEffect(() => {
    if (portrait === displayPortrait) return;
    if (prefersReducedMotion()) {
      setPrevPortrait(null);
      setDisplayPortrait(portrait);
      setFadeInActive(true);
      return;
    }
    setPrevPortrait(displayPortrait);
    setDisplayPortrait(portrait);
    setFadeInActive(false);
    const raf = requestAnimationFrame(() => setFadeInActive(true));
    const timer = setTimeout(() => setPrevPortrait(null), 220);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [portrait, displayPortrait]);

  const streamLock = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);
  const [error, setError] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [messages, isStreaming]);

  const applyScenario = (scenario: EpisodeScenario | null, restartChat: boolean) => {
    if (isStreaming) return;
    setDemoFinishedNotice(false);
    setError(null);
    setShowScenarioPanel(false);
    setState((s) => {
      if (!restartChat) {
        return { ...s, activeScenario: scenario };
      }
      const openingContent =
        scenario?.openingMessage || persona.character.firstMessage;
      const openingChoices = scenario?.starterChoices?.length
        ? scenario.starterChoices
        : persona.character.sampleDialogues.map((ex) => ex.user).slice(0, 3);
      return {
        ...s,
        sessionId: crypto.randomUUID(),
        activeScenario: scenario,
        evaluatedIds: [],
        suggestion: null,
        messages: [
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: openingContent,
            mood: scenario?.mood || "calm",
            status: "complete",
            nextChoices: openingChoices,
          },
        ],
      };
    });
  };

  const handleApplyCustomScenario = () => {
    const trimmed = customScenarioHook.trim();
    if (!trimmed) return;
    const custom: EpisodeScenario = {
      id: `custom-${Date.now()}`,
      title: trimmed.length > 22 ? `${trimmed.slice(0, 22)}…` : trimmed,
      hook: trimmed,
      openingMessage: persona.character.firstMessage,
      starterChoices: persona.character.sampleDialogues
        .map((ex) => ex.user)
        .slice(0, 3),
      mood: "calm",
    };
    setCustomScenarioHook("");
    applyScenario(custom, false);
  };

  const handleReset = () => {
    if (
      isStreaming ||
      !window.confirm("대화를 초기화할까요? 저장한 장면 카드는 유지됩니다.")
    )
      return;
    applyScenario(activeScenario, true);
  };

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(persona, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const runAssistantStream = async (
    historyForApi: ChatMessage[],
    latestUserText: string,
  ) => {
    if (streamLock.current) return;

    // 0-cost local interactive onboarding mode (no API calls for scripted demo turns)
    if (demoMode) {
      const priorUserTurns = Math.max(
        0,
        historyForApi.filter((m) => m.role === "user").length - 1,
      );
      const localReply = getDemoLocalReply(
        activeScenario?.id,
        priorUserTurns,
        latestUserText,
      );
      if (!localReply) {
        setDemoFinishedNotice(true);
        return;
      }

      streamLock.current = true;
      setError(null);
      const assistantId = `assistant-${crypto.randomUUID()}`;
      setMessages([
        ...historyForApi,
        { id: assistantId, role: "assistant", content: "", status: "streaming" },
      ]);
      setIsStreaming(true);

      await new Promise((r) =>
        setTimeout(r, prefersReducedMotion() ? 40 : 260),
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: localReply.rawText,
                status: "complete",
                mood: localReply.mood,
                affectionDelta: localReply.affectionDelta,
                nextChoices: localReply.nextChoices,
              }
            : m,
        ),
      );
      if (localReply.isLastDemoTurn) {
        setDemoFinishedNotice(true);
      }
      setIsStreaming(false);
      streamLock.current = false;
      return;
    }

    streamLock.current = true;
    const controller = new AbortController();
    controllerRef.current = controller;

    setError(null);
    const assistantId = `assistant-${crypto.randomUUID()}`;
    const baseAffection = computeAffection(historyForApi, 35);

    setMessages([
      ...historyForApi,
      { id: assistantId, role: "assistant", content: "", status: "streaming" },
    ]);
    setIsStreaming(true);

    try {
      const res = await fetch("/api/chat", {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona,
          affection: baseAffection,
          activeScenario,
          messages: historyForApi.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "응답 생성에 실패했습니다.");
      }

      if (!res.body) {
        throw new Error("스트리밍 응답을 읽을 수 없습니다.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });

        const parsed = parseAssistantMessage(accumulated);

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: accumulated,
                  mood: m.mood ?? parsed.mood,
                  // Do not commit affectionDelta until stream completes
                  affectionDelta: undefined,
                }
              : m,
          ),
        );
      }

      accumulated += decoder.decode();
      const finalParsed = parseAssistantMessage(accumulated);
      if (!finalParsed.cleanText)
        throw new Error("응답이 비어 있어요. 다시 시도해 주세요.");
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: accumulated,
                status: "complete",
                mood: m.mood ?? finalParsed.mood,
                affectionDelta: finalParsed.affectionDelta,
                nextChoices: finalParsed.nextChoices,
              }
            : m,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "대화 중 오류가 발생했습니다.",
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, status: "interrupted", affectionDelta: undefined }
            : m,
        ),
      );
    } finally {
      setIsStreaming(false);
      streamLock.current = false;
    }
  };

  const handleSend = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || streamLock.current) return;

    if (demoMode && completedUserTurns >= DEMO_LOCAL_MAX_TURNS) {
      setDemoFinishedNotice(true);
      return;
    }

    setInput("");

    const userMsg: ChatMessage = {
      id: `user-${crypto.randomUUID()}`,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [
      ...messages.filter(
        (m) => m.status !== "interrupted" && m.status !== "streaming",
      ),
      userMsg,
    ];
    await runAssistantStream(nextHistory, trimmed);
  };

  const handleRetryInterrupted = async (interruptedId: string) => {
    if (streamLock.current) return;
    const idx = messages.findIndex((m) => m.id === interruptedId);
    if (idx <= 0) return;
    const historyWithoutInterrupted = messages
      .slice(0, idx)
      .filter((m) => m.status !== "interrupted" && m.status !== "streaming");
    if (!historyWithoutInterrupted.length) return;
    const lastUser = [...historyWithoutInterrupted]
      .reverse()
      .find((m) => m.role === "user");
    await runAssistantStream(
      historyWithoutInterrupted,
      lastUser?.content || "",
    );
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const moodInfo = MOOD_META[currentMood];
  const lastInterruptedId = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && m.status === "interrupted")?.id;

  return (
    <>
      <div className="mx-auto mb-2.5 flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <CardRecommendations />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isStreaming}
            onClick={() => {
              setDemoFinishedNotice(false);
              setState((s) => ({ ...s, demoMode: !s.demoMode }));
            }}
            className={`studio-button py-1 text-[11px] ${
              demoMode
                ? "border-emerald-400/45 bg-emerald-400/15 text-emerald-100"
                : "text-slate-300"
            }`}
            title="무료 맛보기 모드는 API 호출 없이 3턴까지 시나리오 대화를 체험할 수 있습니다."
          >
            {demoMode
              ? `무료 맛보기 (${Math.min(completedUserTurns, DEMO_LOCAL_MAX_TURNS)}/${DEMO_LOCAL_MAX_TURNS}턴 · 0원)`
              : "Gemini AI 자유 대화"}
          </button>
          {moodStats.surprisedFallbackCount > 0 && (
            <span
              className="hidden rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-400 sm:inline"
              title="놀람(surprised) 감정은 현재 기본 표정으로 매핑됩니다."
            >
              놀람→기본 폴백 {moodStats.surprisedFallbackCount}회
            </span>
          )}
          <button
            type="button"
            className="studio-button"
            onClick={() => setShowLibrary(true)}
          >
            장면 카드 {state.cards.length}
            {generatingCardIds.length > 0 && (
              <span className="ml-1 rounded bg-sky-400/20 px-1.5 py-0.5 text-[10px] text-sky-200">
                삽화 생성 중 {generatingCardIds.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main chat container sized cleanly for mobile dvh so composer is never obscured */}
      <div className="mx-auto grid h-[calc(100dvh-13.5rem)] min-h-[420px] w-full max-w-6xl gap-6 sm:h-[calc(100dvh-12.5rem)] lg:h-[calc(100vh-148px)] lg:min-h-[600px] lg:grid-cols-12">
        {/* Left: Full-Height Illustration Showcase (Desktop) */}
        <div className="relative hidden overflow-hidden rounded-2xl border border-white/15 bg-[#0E1219] lg:col-span-5 lg:block">
          {prevPortrait && (
            <img
              src={prevPortrait}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          )}
          <img
            src={displayPortrait}
            alt={persona.character.name}
            className={`expression-crossfade h-full w-full object-cover object-top ${
              fadeInActive ? "opacity-100" : "opacity-0"
            }`}
          />

          {/* Dynamic Mood Aura */}
          <div
            className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${moodInfo.glow} transition-all duration-700`}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#090B0F]/80 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#090B0F] via-[#090B0F]/80 to-transparent" />

          {/* Top Mood & Affection HUD */}
          <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md transition-colors duration-500 ${moodInfo.badge}`}
            >
              <Sparkles className="h-3 w-3" />
              {moodInfo.label}
            </span>

            <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs text-slate-200 backdrop-blur-md">
              <Heart className="h-3.5 w-3.5 text-rose-300" />
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-300 to-rose-300 transition-all duration-500"
                  style={{ width: `${affection}%` }}
                />
              </div>
              <span className="tabular-nums text-[11px] text-slate-300">
                {affection}
              </span>
            </div>
          </div>

          {/* Bottom Character Info */}
          <div className="absolute inset-x-0 bottom-0 space-y-2 p-6">
            <div className="flex flex-wrap gap-1.5">
              {persona.character.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[11px] text-slate-200 backdrop-blur-md"
                >
                  #{tag}
                </span>
              ))}
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              {persona.character.name}
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              {activeScenario ? activeScenario.hook : persona.character.worldSetting}
            </p>
          </div>
        </div>

        {/* Right: Immersive Dark Chat Column */}
        <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#10141C]/90 backdrop-blur-xl lg:col-span-7">
          {/* Chat Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="캐릭터 표정 크게 보기"
                className="relative shrink-0 lg:hidden"
                onClick={() => portraitDialog.current?.showModal()}
              >
                <img
                  key={displayPortrait}
                  src={displayPortrait}
                  alt={persona.character.name}
                  className="expression-portrait h-11 w-11 rounded-full border border-white/20 object-cover object-top"
                />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-white">
                    {persona.character.name}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${moodInfo.badge}`}
                  >
                    {moodInfo.label}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-rose-200 lg:hidden">
                    <Heart className="h-2.5 w-2.5" />
                    {affection}
                  </span>
                </div>
                <p className="line-clamp-1 text-xs text-slate-400">
                  {persona.character.relationship}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={isStreaming}
                onClick={onGoToNovel}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-400 to-cyan-300 px-2.5 py-1.5 text-xs font-semibold text-[#061018] transition hover:brightness-105 sm:px-3"
                title="지금까지의 대화를 웹소설로 각색하고 일러스트를 배치합니다"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">웹소설화</span>
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="hidden items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5 sm:flex"
                title="페르소나 JSON 복사"
              >
                {copiedJson ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                disabled={isStreaming}
                onClick={onEditPersona}
                className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5 sm:px-2.5"
                title="페르소나 · 표정 수정"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={isStreaming}
                onClick={handleReset}
                className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5 sm:px-2.5"
                title="대화 초기화"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Episode Scenario Bar (Always visible quick pills + 1-line custom setup) */}
          <div className="shrink-0 border-b border-white/10 bg-[#0C1017]/90 px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-1.5">
                <Clapperboard className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span className="text-[11px] font-medium text-sky-200">
                  이번 화 상황
                </span>
              </div>
              <div className="flex flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:justify-end">
                {scenarios.map((sc) => {
                  const isActive = activeScenario?.id === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      disabled={isStreaming}
                      onClick={() => applyScenario(sc, true)}
                      title={sc.hook}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        isActive
                          ? "border-sky-400/70 bg-sky-400/20 text-sky-100"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-sky-400/40 hover:text-white"
                      }`}
                    >
                      {sc.title}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => setShowScenarioPanel((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-sky-400/40 hover:text-white"
                >
                  + 직접 입력
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${showScenarioPanel ? "rotate-180" : ""}`}
                  />
                </button>
              </div>
            </div>

            {activeScenario && !showScenarioPanel && (
              <p className="mt-1.5 line-clamp-1 text-[11px] text-slate-400">
                {activeScenario.hook}
              </p>
            )}

            {showScenarioPanel && (
              <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={customScenarioHook}
                    onChange={(e) => setCustomScenarioHook(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleApplyCustomScenario();
                      }
                    }}
                    placeholder="직접 1줄 상황 입력 (예: 막차 끊긴 편의점 앞, 우산이 하나뿐이다)"
                    className="studio-field flex-1 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!customScenarioHook.trim()}
                    onClick={handleApplyCustomScenario}
                    className="studio-button py-1.5 text-xs"
                  >
                    1줄 적용
                  </button>
                  {activeScenario && (
                    <button
                      type="button"
                      onClick={() => applyScenario(null, false)}
                      className="studio-button py-1.5 text-xs text-slate-400"
                    >
                      상황 해제
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  상황을 고르면 추가 AI 호출 없이 채팅과 웹소설 각색 모두에 자동
                  반영됩니다.
                </p>
              </div>
            )}
          </div>

          {/* Non-intrusive inline suggestion banner (never covers composer) */}
          {state.suggestion && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 bg-sky-400/10 px-4 py-2 text-xs text-sky-100">
              <div className="min-w-0 flex-1">
                <span className="text-sky-300">장면 추천 · </span>
                <b className="truncate">{state.suggestion.title}</b>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  className="studio-button border-sky-400/50 bg-sky-400/20 py-1 text-[11px] text-white"
                  disabled={isStreaming}
                  onClick={() =>
                    setSaveTarget({
                      id: state.suggestion!.sourceMessageIds.at(-1)!,
                      suggested: state.suggestion!,
                    })
                  }
                >
                  저장하기
                </button>
                <button
                  type="button"
                  className="studio-button py-1 text-[11px]"
                  onClick={() =>
                    setState((s) => ({
                      ...s,
                      dismissed: s.suggestion
                        ? [
                            ...s.dismissed,
                            { ...s.suggestion, sessionId: s.sessionId },
                          ]
                        : s.dismissed,
                      suggestion: null,
                    }))
                  }
                >
                  넘기기
                </button>
              </div>
            </div>
          )}

          {/* Messages Feed */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-sky-400/25 bg-sky-400/15 px-4 py-2.5 text-sm leading-relaxed text-sky-50">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const parsed = parseAssistantMessage(msg.content);
              const isEmptyStreaming =
                msg.status === "streaming" && parsed.segments.length === 0;

              return (
                <div
                  id={`message-${msg.id}`}
                  key={msg.id}
                  className="flex flex-col items-start gap-1.5"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-medium text-slate-200">
                      {persona.character.name}
                    </span>
                    {msg.status !== "streaming" &&
                      msg.status !== "interrupted" &&
                      msg.affectionDelta !== undefined &&
                      msg.affectionDelta !== 0 && (
                        <span
                          className={
                            msg.affectionDelta > 0
                              ? "text-rose-300"
                              : "text-slate-500"
                          }
                        >
                          {msg.affectionDelta > 0
                            ? `+${msg.affectionDelta}`
                            : msg.affectionDelta}
                        </span>
                      )}
                    {msg.status !== "streaming" &&
                      msg.status !== "interrupted" &&
                      msg.content && (
                        <button
                          type="button"
                          className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300 transition hover:border-sky-400/40 hover:text-sky-100 disabled:opacity-40"
                          disabled={isStreaming}
                          onClick={() => setSaveTarget({ id: msg.id })}
                        >
                          이 장면 저장
                        </button>
                      )}
                  </div>

                  <div className="max-w-[90%] space-y-2 rounded-2xl rounded-tl-sm border border-white/10 bg-[#161C26]/90 px-4 py-3 text-sm leading-7">
                    {isEmptyStreaming ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" />
                        답장을 생각하는 중...
                      </span>
                    ) : parsed.segments.length > 0 ? (
                      parsed.segments.map((seg, idx) => {
                        if (seg.type === "narration") {
                          return (
                            <p
                              key={idx}
                              className="text-[13px] italic leading-relaxed text-slate-400"
                            >
                              {seg.content}
                            </p>
                          );
                        }
                        if (seg.type === "dialogue") {
                          return (
                            <p key={idx} className="font-normal text-slate-100">
                              {seg.content}
                            </p>
                          );
                        }
                        return (
                          <p key={idx} className="text-slate-200">
                            {seg.content}
                          </p>
                        );
                      })
                    ) : (
                      <p className="text-xs text-slate-500">
                        (응답이 완료되지 않았습니다.)
                      </p>
                    )}
                  </div>

                  {msg.status === "interrupted" && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-rose-300">
                      <span>중단된 응답 · 호감도 미반영 · 카드 저장 제외</span>
                      {msg.id === lastInterruptedId && (
                        <button
                          type="button"
                          disabled={isStreaming}
                          onClick={() => void handleRetryInterrupted(msg.id)}
                          className="studio-button border-rose-400/40 py-1 text-[11px] text-rose-100"
                        >
                          <RefreshCw className="h-3 w-3" />
                          응답 다시 시도
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {demoFinishedNotice && demoMode && (
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
                <p className="font-semibold">
                  무료 맛보기 {DEMO_LOCAL_MAX_TURNS}턴을 완료했어요!
                </p>
                <p className="mt-1 text-emerald-200/80">
                  다른 상황을 선택해 무료로 더 체험하거나, 지금 대화를 바로
                  웹소설로 각색해 보세요. Gemini AI 모드로 전환하면 자유롭게
                  이어갈 수 있습니다.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onGoToNovel}
                    className="studio-button border-sky-400/50 bg-sky-400/20 text-sky-100"
                  >
                    웹소설화 해보기
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoFinishedNotice(false);
                      setState((s) => ({ ...s, demoMode: false }));
                    }}
                    className="studio-button border-emerald-400/50 bg-emerald-400/20 text-white"
                  >
                    Gemini AI로 자유 대화 이어가기
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScenarioPanel(true)}
                    className="studio-button"
                  >
                    다른 상황 체험
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Turn-by-turn continuation chips + story twist trigger */}
          {continuationChips.length > 0 && !demoFinishedNotice && (
            <div className="shrink-0 space-y-1.5 border-t border-white/10 bg-[#0C1017]/60 px-4 pt-2 pb-1.5 sm:px-5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>다음 대화 소재 (눌러서 바로 답장)</span>
                <div className="flex items-center gap-1">
                  {STORY_TWIST_CHIPS.map((twist) => (
                    <button
                      key={twist.label}
                      type="button"
                      disabled={isStreaming}
                      onClick={() => void handleSend(twist.text)}
                      className="rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-400/20 disabled:opacity-40"
                      title={twist.text}
                    >
                      +{twist.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-nowrap gap-2 overflow-x-auto pb-0.5 sm:flex-wrap">
                {continuationChips.map((choice, i) => (
                  <button
                    key={`${i}-${choice}`}
                    type="button"
                    onClick={() => void handleSend(choice)}
                    disabled={isStreaming}
                    className="shrink-0 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1.5 text-xs text-sky-100 transition hover:border-sky-400/60 hover:bg-sky-400/20 disabled:opacity-40"
                    title="클릭해 바로 이어가기"
                  >
                    {choice}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Composer (always pinned at bottom, unobstructed) */}
          <div className="shrink-0 border-t border-white/10 p-3 sm:p-4">
            <div className="flex items-end gap-2 rounded-xl border border-white/10 bg-[#090B0F]/90 p-2 focus-within:border-sky-400/45">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  demoMode
                    ? "위 추천 칩을 누르거나 직접 입력해 0원 맛보기 체험..."
                    : `${persona.character.name}에게 말 걸기... (행동은 *...* 로 입력)`
                }
                className="max-h-28 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={isStreaming || !input.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-400 text-[#061018] transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-35"
                title="전송"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Enlarged Portrait Dialog */}
      <dialog
        ref={portraitDialog}
        className="studio-sheet border border-white/15 bg-[#10141c] p-4 text-white backdrop:bg-black/75 sm:max-w-md"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{persona.character.name}</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${moodInfo.badge}`}
            >
              {moodInfo.label}
            </span>
          </div>
          <button
            type="button"
            className="studio-button"
            onClick={() => portraitDialog.current?.close()}
          >
            닫기
          </button>
        </div>
        <img
          src={displayPortrait}
          alt={`${persona.character.name} · ${moodInfo.label}`}
          className="mx-auto max-h-[60dvh] w-full rounded-xl object-cover object-top"
        />
        <div className="mt-3 flex items-center justify-between text-xs text-slate-300">
          <span className="line-clamp-1">{persona.character.tagline}</span>
          <span className="ml-2 inline-flex shrink-0 items-center gap-1 text-rose-200">
            <Heart className="h-3.5 w-3.5 text-rose-300" />
            {affection} / 100
          </span>
        </div>
      </dialog>

      {saveTarget && (
        <SceneCardSaveDialog
          key={saveTarget.id}
          messageId={saveTarget.id}
          suggested={saveTarget.suggested}
          onClose={() => setSaveTarget(null)}
        />
      )}

      {showLibrary && (
        <SceneCardLibrary
          onClose={() => setShowLibrary(false)}
          onGoToNovel={onGoToNovel}
          onShowMessage={(id) => {
            requestAnimationFrame(() =>
              document
                .getElementById(`message-${id}`)
                ?.scrollIntoView({
                  behavior: prefersReducedMotion() ? "auto" : "smooth",
                  block: "center",
                }),
            );
          }}
        />
      )}
    </>
  );
}
