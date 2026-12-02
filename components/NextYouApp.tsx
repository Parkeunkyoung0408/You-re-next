"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronDown,
  FileText,
  Heart,
  MapPin,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useStudio } from "./StudioProvider";
import ProjectBackup from "./ProjectBackup";
import {
  advanceRomancePhase,
  type RomanceUpdate,
  APPOINTMENT_PRESETS_BY_CONTEXT,
  beginRomance,
  buildDemoReply,
  closeChapter,
  completeTurns,
  confirmAppointmentPromise,
  CONTRACT_BLIND_DATE_CONTENT,
  deferMeeting,
  describeVenueScene,
  detectContextFromPlace,
  detectConversationAtmosphere,
  detectMeetingContext,
  getAppointmentOptions,
  getContractMemoLines,
  inferUserStance,
  canArrangeMeeting,
  hasPendingBlindDate,
  isExplicitFarewellInput,
  nextChapter,
  settleFarewellChapter,
  splitMessageBubbles,
  startArrangingMeeting,
} from "@/lib/romance";
import { RelationNotesSchema } from "@/lib/studio";
import { parseAssistantMessage, type ChatMessage } from "@/lib/persona";
import { GeneratedNovelSchema, hydrateWebNovel } from "@/lib/novel";
import { referencePayload } from "@/lib/clientMedia";
import { normalizeDataUrlToWebp } from "@/lib/mediaAssets";
import type {
  RelationNotes,
  RomanceAppointment,
  RomancePhase,
  Studio,
} from "@/lib/studio";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const VALID_AI_PHASES = new Set<RomancePhase>([
  "opening",
  "conversation",
  "negotiation",
  "incident",
  "reaction",
  "invitation",
  "defer",
]);

const VALID_STANCES = new Set<RelationNotes["userStance"]>([
  "playful",
  "negotiating",
  "guarded",
  "supportive",
  "unknown",
]);

export default function NextYouApp({ legacy }: { legacy: ReactNode }) {
  const {
    state,
    setState,
    saveError,
    retrySave,
    recoveryNotice,
    dismissRecoveryNotice,
  } = useStudio();

  const [view, setView] = useState<"home" | "story" | "shelf" | "legacy">(
    state.story ? "story" : "home",
  );
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [slowWaiting, setSlowWaiting] = useState(false);
  const [error, setError] = useState("");
  const [quotaHit, setQuotaHit] = useState(false);
  const [editingChapter, setEditingChapter] = useState<number | null>(null);
  const [illustratingVenue, setIllustratingVenue] = useState(false);
  const [activeArchive, setActiveArchive] = useState<string | null>(null);
  const [showMemoProp, setShowMemoProp] = useState(false);

  // Appointment selection state (Section 7.1)
  const [selectedPreset, setSelectedPreset] = useState<string>("");
  const [customWhen, setCustomWhen] = useState("");
  const [customWhere, setCustomWhere] = useState("");

  // Smart scroll: never hijack when user is reading earlier messages (Section 9)
  const feedRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);

  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      controller.current?.abort();
      if (slowTimer.current) clearTimeout(slowTimer.current);
    };
  }, []);

  const story = state.story;
  useEffect(() => {
    if (!busy && (state.story?.status === "writing" || state.story?.pauseReason === "farewell")) {
      const settled = settleFarewellChapter(state);
      if (settled !== state) setState(s => settleFarewellChapter(s));
    }
  }, [busy, state, setState]);
  const turns = completeTurns(state.messages);
  const choiceReady = canArrangeMeeting(story, state.messages);
  const scheduledBlindDate = hasPendingBlindDate(story);
  const currentAtmosphere: "warm" | "tense" =
    story?.atmosphere || detectConversationAtmosphere(state.messages);
  const isTense = currentAtmosphere === "tense";
  const meetingContext = detectMeetingContext(state.messages);
  const contextMeta = APPOINTMENT_PRESETS_BY_CONTEXT[meetingContext];
  const appointmentOptions = getAppointmentOptions(
    state.messages,
    currentAtmosphere,
  ).map(option => scheduledBlindDate && option.id !== "mentioned-in-chat"
    ? {...option, when: option.when.replace(/오늘|이번 주말/g, "내일"), label: option.label.replace(/오늘|이번 주말/g, "내일")}
    : option);
  const activePresetId =
    selectedPreset === "custom" ||
    appointmentOptions.some((opt) => opt.id === selectedPreset)
      ? selectedPreset
      : appointmentOptions[0]?.id || "custom";

  const blocked =
    busy ||
    editingChapter !== null ||
    illustratingVenue ||
    state.messages.some((m) => m.status === "streaming");

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 80;
    isNearBottomRef.current = near;
    if (near) setHasUnreadBelow(false);
  };

  useEffect(() => {
    if (view !== "story") return;
    if (isNearBottomRef.current) {
      bottomRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest",
      });
    } else if (state.messages.length > 1) {
      setHasUnreadBelow(true);
    }
  }, [state.messages, view]);

  function start(mode: "live" | "demo") {
    if (blocked) return;
    if (
      state.persona &&
      !state.story &&
      !window.confirm(
        "이전에 작업하던 캐릭터 대화가 있어요. 필요한 내용은 백업 후 시작해 주세요. 새로운 이야기를 시작할까요?",
      )
    ) {
      return;
    }
    setState((s) => beginRomance(s, "contract", mode));
    setInput("");
    setError("");
    setQuotaHit(false);
    setShowMemoProp(false);
    isNearBottomRef.current = true;
    setHasUnreadBelow(false);
    setView("story");
  }

  function switchToFreeMode() {
    if (blocked || !story) return;
    setQuotaHit(false);
    setError("");
    setState((s) => {
      if (!s.story) return s;
      const cleaned = s.messages.filter((m) => m.status !== "interrupted");
      return {
        ...s,
        demoMode: true,
        messages: cleaned,
        story: { ...s.story, mode: "demo" },
      };
    });
  }

  function toggleStoryMode() {
    if (blocked || !story) return;
    setQuotaHit(false);
    setError("");
    const nextMode = story.mode === "demo" ? "live" : "demo";
    setState((s) =>
      !s.story
        ? s
        : {
            ...s,
            demoMode: nextMode === "demo",
            story: { ...s.story, mode: nextMode },
          },
    );
  }

  function cancelResponse() {
    controller.current?.abort();
  }

  async function respond(history: ChatMessage[]) {
    if (!story || lock.current || story.status !== "writing")
      return;
    lock.current = true;
    setBusy(true);
    setSlowWaiting(false);
    setError("");

    const session = state.sessionId;
    const userMsg = history.at(-1)!;
    const assistantId = crypto.randomUUID();
    const abort = new AbortController();
    controller.current = abort;

    setState((s) =>
      s.sessionId !== session
        ? s
        : {
            ...s,
            messages: [
              ...history,
              {
                id: assistantId,
                role: "assistant",
                content: "",
                status: "streaming",
              },
            ],
          },
    );

    const update = (
      content: string,
      status: "streaming" | "complete" | "interrupted",
    ) =>
      setState((s) =>
        s.sessionId !== session
          ? s
          : {
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantId ? { ...m, content, status } : m,
              ),
            },
      );

    let result = "";
    let demoTransition: RomanceUpdate | undefined;

    if (slowTimer.current) clearTimeout(slowTimer.current);
    if (story.mode === "live") {
      slowTimer.current = setTimeout(() => {
        setSlowWaiting(true);
      }, 7000);
    }

    try {
      if (story.mode === "demo") {
        const out = buildDemoReply(story, turns, userMsg.content, history);
        demoTransition = out;
        const bubbles = splitMessageBubbles(out.reply);
        const stepDelay = prefersReducedMotion() ? 60 : 300;
        let built = "";
        for (let i = 0; i < bubbles.length; i++) {
          await new Promise<void>((resolve, reject) => {
            const t = setTimeout(resolve, i === 0 ? stepDelay : stepDelay + 80);
            abort.signal.addEventListener("abort", () => {
              clearTimeout(t);
              reject(new Error("답장을 중단했어요."));
            });
          });
          built = built ? `${built}\n\n${bubbles[i]}` : bubbles[i];
          result = built;
          if (i < bubbles.length - 1) {
            update(result, "streaming");
          }
        }
      } else {
        const res = await fetch("/api/chat", {
          method: "POST",
          signal: abort.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            persona: state.persona,
            messages: history.map(({ role, content }) => ({ role, content })),
            romance: {
              episode: story.episode,
              revealed: story.revealed,
              turn: turns,
              tone: story.tone,
              phase: story.phase || "opening",
              relationNotes: story.relationNotes,
              appointment: story.appointment,
              memories: story.chapters
                .map((c) =>
                  c.messages
                    .map(
                      (m) =>
                        `${m.role}: ${parseAssistantMessage(m.content).cleanText}`,
                    )
                    .join("\n"),
                )
                .join("\n\n")
                .slice(-20000),
            },
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (res.status === 429 || data.code === "QUOTA_EXCEEDED") {
            setQuotaHit(true);
          }
          throw new Error(data.error || "답장을 받지 못했어요.");
        }
        if (!res.body) throw new Error("답장을 읽지 못했어요.");
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          const decoded = decoder.decode(chunk.value, { stream: true });
          if (decoded && slowTimer.current) {
            clearTimeout(slowTimer.current);
            slowTimer.current = null;
            setSlowWaiting(false);
          }
          result += decoded;
          update(result, "streaming");
        }
        result += decoder.decode();
        const parsed = parseAssistantMessage(result);
        if (!parsed.cleanText.trim()) {
          throw new Error("답장이 비어 있어요. 다시 시도해 주세요.");
        }

        // Validate model-returned transition metadata safely (Section 8.2)
        const rawPhase = parsed.beatMeta?.phase as RomancePhase | undefined;
        const rawStance = parsed.beatMeta?.stance as
          | RelationNotes["userStance"]
          | undefined;
        const inferredStance = inferUserStance(
          userMsg.content,
          story.relationNotes?.userStance || "unknown",
        );
        const rawContract = parsed.beatMeta?.contract;
        const contractStatus = ["proposed", "agreed", "withdrawn", "ended"].includes(rawContract || "")
          ? rawContract as RelationNotes["contractStatus"]
          : story.relationNotes?.contractStatus || "proposed";

        const directedNotes = parsed.beatMeta?.state
          ? RelationNotesSchema.parse(JSON.parse(decodeURIComponent(parsed.beatMeta.state)))
          : undefined;
        demoTransition = {
          notes: directedNotes,
          nextPhase:
            rawPhase && VALID_AI_PHASES.has(rawPhase) ? rawPhase : undefined,
          stance:
            rawStance && VALID_STANCES.has(rawStance)
              ? rawStance
              : inferredStance,
          contractStatus,
          fact: parsed.beatMeta?.fact?.slice(0, 160),
          plan: parsed.beatMeta?.plan,
          thread: parsed.beatMeta?.thread,
          resolved: parsed.beatMeta?.resolved,
        };
      }

      setState((s) => {
        if (s.sessionId !== session) return s;
        const withDone: Studio = {
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantId
              ? { ...m, content: result, status: "complete" }
              : m,
          ),
        };
        return advanceRomancePhase(
          withDone,
          userMsg.id,
          assistantId,
          demoTransition || {},
        );
      });
    } catch (e) {
      update(result, "interrupted");
      setError(e instanceof Error ? e.message : "답장을 받지 못했어요.");
    } finally {
      if (slowTimer.current) {
        clearTimeout(slowTimer.current);
        slowTimer.current = null;
      }
      setSlowWaiting(false);
      lock.current = false;
      setBusy(false);
    }
  }

  function send(text = input) {
    const trimmed = text.trim();
    if (
      !trimmed ||
      blocked ||
      story?.status !== "writing" ||
      state.messages.at(-1)?.status === "interrupted"
    ) {
      return;
    }

    // Section 8.2: explicit farewell intent can conclude cleanly at any phase (with clear confirmation)
    if (
      isExplicitFarewellInput(trimmed) &&
      window.confirm(
        "여기서 이야기를 작별로 마무리할까요? 지금까지 나눈 대화가 한 편의 완결로 책장에 남아요.",
      )
    ) {
      setInput("");
      const completed = closeChapter(state, "part", undefined, {
        explicitEarlyFarewell: true,
      });
      if (completed !== state) {
        setState(completed);
        setError("");
      }
      return;
    }

    setInput("");
    isNearBottomRef.current = true;
    setHasUnreadBelow(false);
    void respond([
      ...state.messages,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        status: "complete",
      },
    ]);
  }

  function retry() {
    if (blocked) return;
    const index = state.messages.findIndex((m) => m.status === "interrupted");
    if (index >= 0) void respond(state.messages.slice(0, index));
  }

  function handleDefer() {
    if (blocked || lock.current) return;
    const next = deferMeeting(state);
    if (next === state) return;
    setState(next);
    setError("");
    isNearBottomRef.current = true;
  }

  function beginMeetingArrangement() {
    if (blocked || lock.current) return;
    const next = startArrangingMeeting(state);
    if (next === state) return;
    setState(next);
    setError("");
    isNearBottomRef.current = true;
  }

  function resolveAppointment(): RomanceAppointment {
    if (activePresetId === "custom") {
      const where = customWhere.trim() || "역 근처 조용한 카페";
      return {
        when: customWhen.trim() || (scheduledBlindDate ? "내일 오후 4시" : "오늘 저녁"),
        where,
        context: detectContextFromPlace(where, meetingContext),
      };
    }
    const preset =
      appointmentOptions.find((p) => p.id === activePresetId) ||
      appointmentOptions[0];
    return {
      when: preset.when,
      where: preset.where,
      note: preset.note,
      context: detectContextFromPlace(preset.where, meetingContext),
    };
  }

  function handleConfirmAppointment() {
    if (blocked || lock.current || !story) return;
    const appt = resolveAppointment();
    // Section 7.1: Always go through promised (short expectation exchange) before reveal!
    const next = confirmAppointmentPromise(state, appt);
    if (next === state) return;
    setState(next);
    setError("");
    isNearBottomRef.current = true;
  }

  function handleEnterMeetingPlace() {
    if (blocked || lock.current || !story) return;
    const completed = closeChapter(state, "meet", story.appointment);
    if (completed === state) return;
    setQuotaHit(false);
    setState(completed);
    setError("");
  }

  function handleFarewell(explicitEarly = false) {
    if (blocked || lock.current) return;
    if (
      explicitEarly &&
      !window.confirm(
        "지금 여기에서 이야기를 완결할까요? 얼굴 공개 없이 지금까지의 대화가 한 편으로 책장에 남아요.",
      )
    ) {
      return;
    }
    const completed = closeChapter(state, "part", undefined, {
      explicitEarlyFarewell: explicitEarly,
    });
    if (completed === state) return;
    setQuotaHit(false);
    setState(completed);
    setError("");
  }

  async function generateVenueIllustration() {
    if (!story || !state.persona || blocked || lock.current) return;
    const latestChapter = story.chapters.at(-1);
    if (!latestChapter) return;
    const venue = describeVenueScene(
      story.appointment,
      currentAtmosphere,
      meetingContext,
    );
    lock.current = true;
    setIllustratingVenue(true);
    setError("");
    const session = state.sessionId;
    try {
      const ref = await referencePayload(state.imageUrl);
      const res = await fetch("/api/illustrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona: state.persona,
          purpose: "novel",
          prompt: venue.illustrationPrompt,
          aspectRatio: "3:4",
          ...ref,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 || data.code === "QUOTA_EXCEEDED") {
          setQuotaHit(true);
        }
        throw new Error(data.error || "약속 장소 장면을 그리지 못했어요.");
      }
      const optimized = await normalizeDataUrlToWebp(
        data.imageUrl,
        "illustration",
      );
      setState((s) => {
        if (s.sessionId !== session || !s.story) return s;
        return {
          ...s,
          story: {
            ...s.story,
            chapters: s.story.chapters.map((c) =>
              c.number === latestChapter.number
                ? {
                    ...c,
                    novel: {
                      ...c.novel,
                      cover: { ...c.novel.cover, imageUrl: optimized },
                      scenes: c.novel.scenes.map((sc, idx) =>
                        idx === c.novel.scenes.length - 1
                          ? {
                              ...sc,
                              illustration: {
                                ...sc.illustration,
                                enabled: true,
                                imageUrl: optimized,
                                caption: `${story.appointment?.when || ""} · ${story.appointment?.where || venue.placeLabel}`,
                              },
                            }
                          : sc,
                      ),
                    },
                  }
                : c,
            ),
          },
        };
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "약속 장소 장면을 그리지 못했어요.",
      );
    } finally {
      lock.current = false;
      setIllustratingVenue(false);
    }
  }

  async function polish(number: number, source: Studio = state) {
    if (!source.story || blocked || lock.current) return;
    const chapter = source.story.chapters.find((c) => c.number === number);
    if (!chapter) return;
    lock.current = true;
    const session = source.sessionId;
    setEditingChapter(number);
    setError("");
    try {
      const res = await fetch("/api/novel", {
        method: "POST",
        signal: AbortSignal.timeout(60000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona: source.persona,
          messages: chapter.messages,
          options: {
            perspective: "first",
            style: "lyrical-romance",
            length: "short",
          },
          romanceEnding: {
            decision: chapter.decision,
            episode: number,
            atmosphere: chapter.atmosphere,
            appointment: chapter.appointment,
            relationNotes: chapter.relationNotes,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 || data.code === "QUOTA_EXCEEDED") {
          setQuotaHit(true);
        }
        throw new Error(data.error || "문장을 다듬지 못했어요.");
      }
      const novel = hydrateWebNovel(
        GeneratedNovelSchema.parse(data.novel),
        source.imageUrl,
      );
      novel.episodeNumber = String(number);
      if (chapter.decision === "part") novel.epilogueTeaser = "";
      // Preserve any already-generated venue scene illustration
      const prevImg = chapter.novel.scenes.at(-1)?.illustration;
      if (prevImg?.enabled && prevImg.imageUrl && novel.scenes.length > 0) {
        novel.scenes[novel.scenes.length - 1].illustration = {
          ...novel.scenes[novel.scenes.length - 1].illustration,
          enabled: true,
          imageUrl: prevImg.imageUrl,
          caption: prevImg.caption,
        };
      }
      setState((s) =>
        s.sessionId !== session || !s.story
          ? s
          : {
              ...s,
              story: {
                ...s.story,
                chapters: s.story.chapters.map((c) =>
                  c.number === number
                    ? { ...c, novel, novelPolished: true }
                    : c,
                ),
              },
            },
      );
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "각색에 실패했어요."} 이미 저장된 이야기와 결말은 그대로 보존되어 있어요.`,
      );
    } finally {
      lock.current = false;
      setEditingChapter(null);
    }
  }

  const archived = state.storyArchive?.find((a) => a.id === activeArchive);
  const readingStory = archived?.story || story;

  function exportStory() {
    if (!readingStory) return;
    const text = readingStory.chapters
      .map(
        (c) =>
          `# 다음도 너 · ${c.number}화\n## ${c.novel.episodeTitle}\n\n${c.novel.scenes.map((s) => s.paragraphs.join("\n\n")).join("\n\n")}\n\n${c.decision === "part" ? "— 완결 —" : "— 다음 화에 계속 —"}`,
      )
      .join("\n\n---\n\n");
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/markdown;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "다음도-너.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const memoLines = story ? getContractMemoLines(story) : [];

  return (
    <div className="ny-app min-h-screen text-[#f3eae6]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <button
            disabled={blocked}
            onClick={() => setView("home")}
            className="text-left"
          >
            <span className="font-serif text-2xl tracking-tight">
              다음도 너<span className="text-rose-300">.</span>
            </span>
            <span className="ml-3 hidden text-xs text-stone-400 sm:inline">
              대화와 선택으로 써나가는 로맨스 소설
            </span>
          </button>
          <nav
            className="flex items-center gap-4 text-xs text-stone-300"
            aria-label="다음도 너 메뉴"
          >
            {story && (
              <button disabled={blocked} onClick={() => setView("story")}>
                우리 이야기
              </button>
            )}
            <button
              disabled={blocked}
              onClick={() => {
                setActiveArchive(null);
                setView("shelf");
              }}
            >
              나의 책장
            </button>
            <details className="relative">
              <summary className="cursor-pointer">보관·설정</summary>
              <div className="absolute right-0 z-30 mt-3 w-[calc(100vw-2.5rem)] max-w-sm rounded-2xl border border-white/15 bg-[#201b25] p-4 shadow-2xl">
                <ProjectBackup />
                <button
                  disabled={blocked}
                  className="mt-3 text-xs underline"
                  onClick={() => setView("legacy")}
                >
                  기존 창작 도구 열기
                </button>
              </div>
            </details>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-6 sm:py-10">
        {saveError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-300/30 p-4 text-sm"
          >
            {saveError}{" "}
            <button className="underline" onClick={retrySave}>
              다시 저장
            </button>
          </div>
        )}
        {recoveryNotice && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-300/25 bg-amber-400/10 px-4 py-3 text-xs text-amber-100"
          >
            <span>{recoveryNotice}</span>
            <button className="underline" onClick={dismissRecoveryNotice}>
              확인
            </button>
          </div>
        )}
        {editingChapter !== null && (
          <p role="status" className="mb-5 text-sm text-rose-200">
            {editingChapter}화의 사건과 대사를 한 편의 소설로 다듬고 있어요.
            이야기는 먼저 책장에 보관했어요.
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300/25 bg-rose-400/10 p-4 text-sm text-rose-200"
          >
            <span>{error}</span>
            {quotaHit && story && story.mode === "live" && (
              <button
                type="button"
                className="ny-primary py-2 text-xs"
                onClick={switchToFreeMode}
              >
                무료 체험 모드로 바로 이어가기
              </button>
            )}
          </div>
        )}

        {/* HOME: Single polished situation-first story card (Section 4 & 5) */}
        {view === "home" && (
          <section className="grid gap-10 py-5 md:grid-cols-[1.15fr_1fr] md:items-center md:py-12">
            <div>
              <p className="mb-6 text-xs tracking-[0.22em] text-rose-200">
                A ROMANCE WRITTEN BY YOU
              </p>
              <h1 className="font-serif text-4xl leading-[1.4] tracking-tight sm:text-5xl">
                너와 나눈 대화가,
                <br />
                우리의 <span className="text-rose-200">첫 화</span>가 된다.
              </h1>
              <p className="mt-6 max-w-md text-sm leading-7 text-stone-300">
                캐릭터와 대화하며 써나가는 나만의 로맨스 소설.
                <br />
                내일 맞선은 이미 잡혔어요.
                <br />
                어떤 마음으로 마주할지는 대화에 따라 달라집니다.
              </p>
              <p className="mt-8 text-xs leading-6 text-stone-400">
                얼굴보다 먼저, 작은 사건과 선택으로 서로를 알아가요.
                <br />
                이어져도, 여기서 끝나도. 우리만의 이야기 한 편.
              </p>
              {story && (
                <button
                  className="ny-secondary mt-6"
                  onClick={() => setView("story")}
                >
                  {story.status === "ended"
                    ? "완결된 이야기 보기"
                    : `${story.episode}화 이어가기`}{" "}
                  <ArrowRight size={15} />
                </button>
              )}
              {!story && state.persona && (
                <button
                  className="ny-secondary mt-6"
                  onClick={() => setView("legacy")}
                >
                  이전에 쓰던 이야기 열기
                </button>
              )}
            </div>

            {/* Flagship Story Card — No character face shown before meeting (Section 4.2) */}
            <article className="relative overflow-hidden rounded-[28px] border border-rose-200/20 bg-[#241e29]/90 p-6 shadow-2xl sm:p-8">
              {/* Prop visual: Unofficial Blind-Date Contract Slip */}
              <div className="mb-5 rounded-2xl border border-rose-200/15 bg-[#1a151f]/90 p-4">
                <div className="flex items-center justify-between text-[10px] tracking-[0.18em] text-rose-200/80">
                  <span className="inline-flex items-center gap-1.5">
                    <FileText size={12} />
                    우리 사이에 남은 메모
                  </span>
                  <span>D-1 · 윤하진(26)</span>
                </div>
                <p className="mt-2.5 font-serif text-xs leading-6 text-stone-300">
                  “내일 맞선 상대입니다. 실례지만, 저 마음에 안 드실 예정이신가요?”
                </p>
              </div>

              {/* 1. Situation-first Title */}
              <h2 className="font-serif text-2xl leading-snug text-white sm:text-[26px]">
                {CONTRACT_BLIND_DATE_CONTENT.title}
              </h2>

              {/* 2. Short conflict & curiosity synopsis */}
              <p className="mt-3 text-sm leading-7 text-stone-300">
                {CONTRACT_BLIND_DATE_CONTENT.synopsis}
              </p>

              {/* 3. Exactly 3 consistent core tags */}
              <div className="mt-4 flex flex-wrap gap-2">
                {CONTRACT_BLIND_DATE_CONTENT.publicTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-rose-200/25 bg-rose-200/10 px-3 py-1 text-xs text-rose-100"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              {/* 4. Start CTAs */}
              <button
                className="ny-primary mt-6 w-full"
                disabled={blocked}
                onClick={() => start("live")}
              >
                우리의 1화 시작하기 <ArrowRight size={16} />
              </button>
              <button
                className="ny-secondary mt-2.5 w-full"
                disabled={blocked}
                onClick={() => start("demo")}
              >
                제한된 분기 샘플 체험하기 (AI 호출 없음)
              </button>

              <p className="mt-4 text-[11px] leading-5 text-stone-400">
                {CONTRACT_BLIND_DATE_CONTENT.contentNotice}
                <br />
                가상의 AI 캐릭터(윤하진)와 진행하며, 무료 체험은 준비된 반응형
                대화로 API 호출 없이 끝까지 즐길 수 있어요.
              </p>
            </article>
          </section>
        )}

        {/* STORY */}
        {view === "story" && story && (
          <section>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs tracking-widest text-rose-200">
                  CHAPTER {String(story.episode).padStart(2, "0")} ·{" "}
                  {CONTRACT_BLIND_DATE_CONTENT.title}
                </p>
                <h1 className="mt-2 font-serif text-3xl">
                  {story.status === "ended"
                    ? "우리의 마지막 문장"
                    : story.status === "meeting"
                      ? "마침내 마주한 두 사람"
                      : story.status === "promised"
                        ? "약속의 시간"
                        : story.status === "arranging"
                        ? scheduledBlindDate ? "내일 맞선, 언제 어디서 볼까요?" : "약속이 생기는 순간"
                          : story.revealed
                            ? "다시 마주 앉은 우리"
                            : "아직은, 얼굴을 모르는 사이"}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
                {story.status === "writing" && (
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={toggleStoryMode}
                    className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[11px] text-rose-100 transition hover:border-rose-200/50"
                  >
                    {story.mode === "demo"
                      ? "준비된 샘플 체험 · AI로 전환"
                      : "AI 자유 대화 · 샘플로 전환"}
                  </button>
                )}
                {story.status === "writing" && (
                  <button
                    type="button"
                    disabled={blocked || turns === 0 || state.messages.at(-1)?.status === "interrupted"}
                    onClick={() => {
                      const saved = closeChapter(state, "pause");
                      if (saved !== state) { setState(saved); setError(""); }
                    }}
                    className="text-[11px] text-stone-400 underline hover:text-rose-200"
                  >
                    여기까지 한 화로 저장하기
                  </button>
                )}
                {story.status === "writing" && (
                  <button type="button" disabled={blocked} className="text-[11px] text-stone-400 underline" onClick={() => handleFarewell(true)}>
                    이야기 완결하기
                  </button>
                )}
              </div>
            </div>

            {/* Active Chat / Arranging / Promised Container */}
            {story.status === "writing" ||
            story.status === "arranging" ||
            story.status === "promised" ? (
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#211c25]">
                {/* Character Header */}
                <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                  <div className="flex items-center gap-3">
                    {story.revealed ? (
                      <img
                        src={state.imageUrl}
                        alt="윤하진"
                        className="h-10 w-10 rounded-full object-cover object-top"
                      />
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-200/10 text-rose-200">
                        <BookOpen size={18} />
                      </span>
                    )}
                    <div>
                      <p className="flex items-center gap-2 text-sm font-medium">
                        윤하진
                        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-normal text-stone-400">
                          AI 캐릭터
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-400">
                        {story.revealed
                          ? story.appointment
                            ? `${story.appointment.where} · 첫 만남 이후`
                            : "첫 만남 이후, 계속되는 이야기"
                          : story.episode === 1 ? "사진 없이 메시지로 알아가는 맞선 전날 밤" : "다시 이어지는 두 사람의 메시지"}
                      </p>
                    </div>
                  </div>

                  {/* Living Contract Memo Prop Toggle */}
                  {!story.revealed && (
                    <button
                      type="button"
                      onClick={() => setShowMemoProp((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/25 bg-rose-200/10 px-3 py-1 text-[11px] text-rose-100 transition hover:border-rose-200/50"
                    >
                      <FileText size={12} />
                      우리 사이 메모 ({memoLines.length})
                      <ChevronDown
                        size={12}
                        className={`transition-transform ${showMemoProp ? "rotate-180" : ""}`}
                      />
                    </button>
                  )}
                </div>

                {/* Expandable Real-Time Contract Memo Prop */}
                {!story.revealed && showMemoProp && (
                  <div className="border-b border-rose-200/15 bg-[#19151e] px-5 py-3.5 text-xs">
                    <p className="mb-2 text-[10px] tracking-[0.16em] text-rose-200/80">
                      우리 사이에 남은 메모 — 대화 내용에 따라 실시간 기록
                    </p>
                    <ul className="space-y-1.5">
                      {memoLines.map((item, idx) => (
                        <li
                          key={`${item.clause}-${idx}`}
                          className="flex items-start gap-2"
                        >
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              item.tone === "withdrawn"
                                ? "bg-stone-500/20 text-stone-300"
                                : item.tone === "highlight"
                                  ? "bg-rose-300/20 text-rose-200"
                                  : "bg-white/10 text-stone-200"
                            }`}
                          >
                            {item.clause}
                          </span>
                          <span
                            className={
                              item.tone === "withdrawn"
                                ? "text-stone-400 line-through"
                                : "text-stone-200"
                            }
                          >
                            {item.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Chat Message Feed */}
                <div
                  ref={feedRef}
                  onScroll={handleFeedScroll}
                  className="max-h-[50dvh] min-h-60 space-y-5 overflow-y-auto px-5 py-6 sm:px-8"
                >
                  {state.messages.map((m) => {
                    const bubbles = splitMessageBubbles(m.content);
                    const isWaitingForFirstToken =
                      m.role === "assistant" &&
                      m.status === "streaming" &&
                      bubbles.length === 0;

                    if (m.role === "user") {
                      return (
                        <div
                          key={m.id}
                          className="ny-bubble-enter ml-auto max-w-[85%] text-right"
                        >
                          <p className="mb-1.5 text-[10px] tracking-widest text-stone-400">
                            나의 문장
                          </p>
                          <p className="inline-block whitespace-pre-wrap rounded-2xl rounded-br-sm bg-rose-200/15 px-4 py-2.5 text-left text-sm leading-7 text-rose-50">
                            {m.content}
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div key={m.id} className="max-w-[92%] space-y-2">
                        <p className="text-[10px] tracking-widest text-stone-400">
                          하진
                        </p>

                        {isWaitingForFirstToken ? (
                          <div
                            role="status"
                            aria-live="polite"
                            className="inline-flex items-center gap-3 rounded-2xl rounded-tl-sm border border-white/10 bg-white/[0.04] px-4 py-3 text-xs text-stone-300"
                          >
                            <span className="ny-typing-dots" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </span>
                            <span>하진(AI)이 답장을 준비하고 있어요</span>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {bubbles.map((bubble, idx) => (
                              <div
                                key={`${m.id}-${idx}`}
                                className="ny-bubble-enter w-fit max-w-full rounded-2xl rounded-tl-sm border border-white/10 bg-white/[0.04] px-4 py-3"
                              >
                                <p className="whitespace-pre-wrap font-serif text-sm leading-7 text-stone-100">
                                  {bubble}
                                </p>
                              </div>
                            ))}
                            {m.status === "streaming" && (
                              <div
                                role="status"
                                className="inline-flex items-center gap-2 pl-1 text-[11px] text-stone-400"
                              >
                                <span
                                  className="ny-typing-dots"
                                  aria-hidden="true"
                                >
                                  <span />
                                  <span />
                                  <span />
                                </span>
                                <span>이어서 준비 중</span>
                              </div>
                            )}
                          </div>
                        )}

                        {slowWaiting && m.status === "streaming" && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-amber-200">
                            <span>
                              AI 응답이 조금 지연되고 있어요. 잠시 기다리거나
                              중단할 수 있어요.
                            </span>
                            <button
                              type="button"
                              onClick={cancelResponse}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 px-2.5 py-1 text-[11px] text-amber-100 hover:bg-amber-300/10"
                            >
                              <X size={12} /> 중단
                            </button>
                          </div>
                        )}

                        {m.status === "interrupted" && (
                          <div className="flex items-center gap-3 pt-1">
                            <span className="text-xs text-rose-300">
                              답장이 중단되었어요.
                            </span>
                            <button
                              className="ny-secondary py-1.5 text-xs"
                              disabled={blocked}
                              onClick={retry}
                            >
                              답장 다시 받기
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {hasUnreadBelow && (
                  <div className="pointer-events-none flex justify-center pb-2">
                    <button
                      type="button"
                      onClick={() => {
                        isNearBottomRef.current = true;
                        setHasUnreadBelow(false);
                        bottomRef.current?.scrollIntoView({
                          behavior: prefersReducedMotion() ? "auto" : "smooth",
                        });
                      }}
                      className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-rose-200/40 bg-[#2d2433] px-3.5 py-1.5 text-xs text-rose-100 shadow-lg"
                    >
                      <ArrowDown size={13} /> 새 답장 보기
                    </button>
                  </div>
                )}

                {/* Bottom Action Area: Promised -> Go to Meeting Place / Arranging / 3-way Invitation Choice / Composer */}
                {story.status === "promised" && story.appointment ? (() => {
                  const promisedVenue = describeVenueScene(
                    story.appointment,
                    currentAtmosphere,
                    meetingContext,
                  );
                  return (
                    <div className="relative overflow-hidden border-t border-rose-200/20 bg-[#1d1722] p-6 sm:p-8">
                      <div
                        className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${promisedVenue.auraClass}`}
                      />
                      <div className="relative">
                        <p className="text-[11px] tracking-[0.18em] text-rose-200">
                          {promisedVenue.placeLabel} · {promisedVenue.ambienceTag}
                        </p>
                        <p className="mt-2 font-serif text-xl text-white">
                          {story.appointment.when}, {story.appointment.where}
                        </p>
                        <p className="mt-2 max-w-xl text-xs leading-6 text-stone-300">
                          {promisedVenue.waitingNarration}
                        </p>
                        <div className="mt-5 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            disabled={blocked}
                            className="ny-primary"
                            onClick={handleEnterMeetingPlace}
                          >
                            약속 장소로 가기 <ArrowRight size={16} />
                          </button>
                          <button
                            type="button"
                            disabled={blocked}
                            className="ny-secondary"
                            onClick={() => handleFarewell(false)}
                          >
                            우리 이야기는 여기까지 할게요.
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })() : story.status === "arranging" ? (
                  <div className="border-t border-rose-200/15 bg-rose-200/5 p-5 sm:p-7">
                    <p className="font-serif text-xl">
                      {scheduledBlindDate ? "내일 맞선에서 볼 시간과 장소를 정해요." : isTense
                        ? "잠깐 만나서 얘기할 시간과 장소를 정해볼까요?"
                        : "우리의 약속을 정해볼까요?"}
                    </p>
                    <p className="mt-1.5 text-xs leading-6 text-stone-400">
                      {appointmentOptions[0]?.id === "mentioned-in-chat"
                        ? "대화에서 언급된 장소가 있어요. 그대로 고르거나 다른 자리를 직접 정할 수 있어요."
                        : "아직 정해진 장소가 없어요. 마음에 드는 자리를 고르거나 직접 입력해 주세요."}
                    </p>

                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {appointmentOptions.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setSelectedPreset(preset.id)}
                          className={`rounded-xl border p-3 text-left text-xs transition ${
                            activePresetId === preset.id
                              ? "border-rose-200/70 bg-rose-200/15 text-white"
                              : "border-white/10 bg-black/15 text-stone-300 hover:border-white/25"
                          }`}
                        >
                          <p className="font-medium">{preset.label}</p>
                          <p className="mt-1 text-[11px] text-stone-400">
                            {preset.when}
                          </p>
                        </button>
                      ))}
                    </div>

                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setSelectedPreset("custom")}
                        className={`text-xs underline ${
                          activePresetId === "custom"
                            ? "text-rose-200"
                            : "text-stone-400"
                        }`}
                      >
                        직접 시간과 장소 적기
                      </button>
                      {activePresetId === "custom" && (
                        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                          <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-xs">
                            <CalendarClock
                              size={14}
                              className="shrink-0 text-rose-200"
                            />
                            <input
                              type="text"
                              value={customWhen}
                              onChange={(e) => setCustomWhen(e.target.value)}
                              placeholder="언제 (예: 내일 저녁 7시)"
                              className="w-full bg-transparent text-stone-100 outline-none placeholder:text-stone-500"
                            />
                          </label>
                          <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-xs">
                            <MapPin
                              size={14}
                              className="shrink-0 text-rose-200"
                            />
                            <input
                              type="text"
                              value={customWhere}
                              onChange={(e) => setCustomWhere(e.target.value)}
                              placeholder={contextMeta.wherePlaceholder}
                              className="w-full bg-transparent text-stone-100 outline-none placeholder:text-stone-500"
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={blocked}
                        className="ny-primary"
                        onClick={handleConfirmAppointment}
                      >
                        이 약속으로 정하기 <Heart size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={blocked}
                        className="ny-secondary"
                        onClick={() => handleFarewell(false)}
                      >
                        우리 이야기는 여기까지 할게요.
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="border-t border-white/10 p-4 sm:p-5">
                    {choiceReady && (
                      <div className="mb-4 rounded-xl border border-rose-200/20 p-4">
                        <p className="text-sm text-rose-100">{scheduledBlindDate ? "내일 맞선은 잡혀 있어요. 시간과 장소를 정해두세요." : "만남 이야기가 나왔어요. 약속을 정하거나 대화를 계속해도 좋아요."}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button disabled={blocked} className="ny-primary" onClick={beginMeetingArrangement}>{scheduledBlindDate ? "맞선 시간·장소 정하기" : "약속 정하기"}</button>
                          {!scheduledBlindDate && <button disabled={blocked} className="ny-secondary" onClick={handleDefer}>조금 더 이야기하고 싶어요.</button>}
                        </div>
                      </div>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        send();
                      }}
                      className="flex items-end gap-3"
                    >
                      <textarea
                        aria-label="나의 다음 문장"
                        maxLength={2000}
                        rows={2}
                        value={input}
                        disabled={
                          blocked ||
                          state.messages.at(-1)?.status === "interrupted"
                        }
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing) return;
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            send();
                          }
                        }}
                        placeholder={
                          story.mode === "demo"
                            ? "위 선택지를 고르거나 직접 답장을 적어보세요."
                            : "선택지를 누르거나 당신의 말로 자유롭게 답장해 보세요."
                        }
                        className="min-w-0 flex-1 resize-none rounded-xl border border-white/10 bg-black/15 p-3 text-sm outline-none focus:border-rose-200/50"
                      />
                      <button
                        aria-label="문장 보내기"
                        className="ny-primary"
                        disabled={
                          blocked ||
                          !input.trim() ||
                          state.messages.at(-1)?.status === "interrupted"
                        }
                      >
                        <Send size={18} />
                      </button>
                    </form>
                    <p className="mt-3 text-[10px] text-stone-500">
                      {story.mode === "demo"
                        ? "샘플은 공동 작전·거절·일상 등 일부 반응만 지원해요. 자유로운 전개는 AI 모드에서 경험할 수 있어요."
                        : "가상의 AI 캐릭터(윤하진)가 당신의 실제 말과 선택에 따라 답장을 준비합니다."}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Meeting Reveal (portrait revealed ONLY here!) or Ended Card */
              (() => {
                const meetingVenue = describeVenueScene(
                  story.appointment,
                  currentAtmosphere,
                  meetingContext,
                );
                const latestChapter = story.chapters.at(-1);
                const customSceneImage =
                  latestChapter?.novel.scenes.at(-1)?.illustration.imageUrl;
                const displayImage = customSceneImage || state.imageUrl;

                return (
                  <div className="grid gap-8 rounded-3xl border border-rose-200/15 bg-[#241e29] p-6 sm:p-9 md:grid-cols-2">
                    {story.status === "meeting" ? (
                      <div className="space-y-3">
                        <div className="relative overflow-hidden rounded-2xl border border-white/10">
                          <img
                            src={displayImage}
                            alt={`${story.appointment?.where || "약속 장소"}에서 만난 윤하진`}
                            style={
                              customSceneImage
                                ? undefined
                                : { filter: meetingVenue.imageFilterCss }
                            }
                            className="max-h-[470px] w-full object-cover object-top"
                          />
                          <div
                            className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${meetingVenue.auraClass}`}
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#141019] via-[#141019]/75 to-transparent p-4">
                            <p className="text-[11px] font-medium text-rose-200">
                              {meetingVenue.placeLabel} ·{" "}
                              {meetingVenue.ambienceTag}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-stone-300">
                              {meetingVenue.sensoryCue}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={blocked}
                          onClick={() => void generateVenueIllustration()}
                          className="ny-secondary w-full py-2 text-xs"
                        >
                          <Sparkles size={14} />
                          {illustratingVenue
                            ? `${story.appointment?.where || "약속 장소"} 장면을 그리는 중…`
                            : customSceneImage
                              ? "이 약속 장소 장면 다시 그리기 (AI)"
                              : "이 약속 장소 장면으로 그리기 (AI 선택)"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex min-h-64 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-200/10 to-transparent">
                        <span className="font-serif text-4xl leading-relaxed text-rose-100">
                          짧았지만,
                          <br />
                          우리의 이야기.
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col justify-center">
                      <p className="text-xs text-rose-200">
                        {story.status === "ended"
                          ? `${story.episode}화 · 완결`
                          : `${story.episode}화 · 다음 화에 계속`}
                      </p>
                      {story.status === "meeting" && story.appointment && (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-stone-300">
                          <MapPin size={13} className="text-rose-200" />
                          {story.appointment.when} · {story.appointment.where}
                        </p>
                      )}
                      <h2 className="mt-4 font-serif text-3xl">
                        {story.status === "paused" ? story.pauseReason === "farewell" ? "오늘 대화는 여기까지." : "여기까지, 우리가 쓴 한 화." : story.status === "ended"
                          ? isTense
                            ? "엇갈린 채로 닫힌 첫 화."
                            : "여기까지여도 괜찮아요."
                          : isTense
                            ? "어긋난 말 너머의 첫 만남."
                            : "메시지 너머의 사람."}
                      </h2>
                      <p className="mt-5 whitespace-pre-wrap text-sm leading-8 text-stone-300">
                        {story.pauseReason === "farewell" ? "나눈 이야기와 약속은 다음 화로 이어집니다." : parseAssistantMessage(
                          state.messages.at(-1)?.content || "",
                        ).cleanText}
                      </p>
                      <button
                        className="ny-secondary mt-6"
                        onClick={() => {
                          setActiveArchive(null);
                          setView("shelf");
                        }}
                      >
                        우리가 쓴 {story.episode}화 읽기 <BookOpen size={16} />
                      </button>
                      {(story.status === "meeting" || story.status === "paused") && (
                        <button
                          className="ny-primary mt-3"
                          disabled={blocked}
                          onClick={() => {
                            setState(nextChapter);
                            setInput("");
                            setError("");
                            isNearBottomRef.current = true;
                          }}
                        >
                          {story.pauseReason === "farewell" ? "다음 화 시작하기" : "다음 화 이어쓰기"} <ArrowRight size={16} />
                        </button>
                      )}
                      {story.status === "ended" && (
                        <button
                          className="mt-4 text-xs text-stone-400 underline"
                          disabled={blocked}
                          onClick={() => setView("home")}
                        >
                          홈으로 돌아가기
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </section>
        )}

        {/* SHELF: Pure reading-first bookshelf (NO raw chat transcript UI; distinguishes draft vs polished novel) */}
        {view === "shelf" && (
          <section className="mx-auto max-w-3xl">
            <p className="text-xs tracking-widest text-rose-200">
              OUR LITTLE LIBRARY
            </p>
            <h1 className="mt-2 font-serif text-3xl">나의 책장</h1>
            <p className="mt-3 text-xs leading-6 text-stone-400">
              우리가 겪은 사건과 선택이 한 편의 로맨스 소설로 남아요.
              <br />이 브라우저에 보관되며, 기기를 바꾸기 전 보관·설정에서
              백업할 수 있어요.
            </p>

            <div className="my-5 flex flex-wrap gap-2">
              <button
                className="ny-secondary"
                aria-pressed={!activeArchive}
                disabled={blocked}
                onClick={() => setActiveArchive(null)}
              >
                현재 이야기
              </button>
              {state.storyArchive?.map((a, i) => (
                <button
                  key={a.id}
                  className="ny-secondary"
                  aria-pressed={activeArchive === a.id}
                  disabled={blocked}
                  onClick={() => setActiveArchive(a.id)}
                >
                  이전 이야기 {state.storyArchive!.length - i} ·{" "}
                  {a.story.status === "ended" ? "완결" : "진행 중"}
                </button>
              ))}
            </div>

            {!readingStory?.chapters.length && (
              <p className="rounded-2xl border border-white/10 p-8 text-sm text-stone-400">
                아직 마친 화가 없어요. 대화를 나누고 만남이나 작별을 선택하면 첫
                화가 책장에 꽂혀요.
              </p>
            )}

            {readingStory?.chapters.map((chapter) => (
              <article
                key={chapter.number}
                className="mb-6 rounded-2xl border border-white/10 bg-[#241e29] p-6 sm:p-9"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      {chapter.number}화 ·{" "}
                      {chapter.decision === "part" ? "완결" : "다음 화에 계속"}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] ${
                        chapter.novelPolished
                          ? "border-rose-200/40 bg-rose-200/15 text-rose-100"
                          : "border-white/15 bg-white/5 text-stone-400"
                      }`}
                    >
                      {chapter.novelPolished ? "소설 각색본" : "기본 정리본"}
                    </span>
                  </div>
                  {chapter.appointment && (
                    <span className="text-stone-400">
                      {chapter.appointment.when} · {chapter.appointment.where}
                    </span>
                  )}
                </div>
                <h2 className="my-4 font-serif text-2xl">
                  {chapter.novel.episodeTitle}
                </h2>
                <div className="space-y-4">
                  {chapter.novel.scenes.map((scene) => (
                    <div key={scene.id} className="space-y-4">
                      {scene.paragraphs.map((p, i) => (
                        <p
                          key={i}
                          className="whitespace-pre-wrap font-serif text-sm leading-8 text-stone-200"
                        >
                          {p}
                        </p>
                      ))}
                      {scene.illustration.enabled &&
                        scene.illustration.imageUrl && (
                          <figure className="my-5 overflow-hidden rounded-2xl border border-white/10">
                            <img
                              src={scene.illustration.imageUrl}
                              alt={
                                scene.illustration.caption ||
                                chapter.novel.episodeTitle
                              }
                              className="max-h-96 w-full object-cover object-top"
                            />
                            {scene.illustration.caption && (
                              <figcaption className="bg-black/30 px-4 py-2 text-center text-xs text-stone-400">
                                {scene.illustration.caption}
                              </figcaption>
                            )}
                          </figure>
                        )}
                    </div>
                  ))}
                </div>
                <p className="mt-8 text-center text-xs text-stone-400">
                  {chapter.decision === "part"
                    ? "— 완결 —"
                    : "— 다음 화에 계속 —"}
                </p>
                {!archived && (
                  <div className="mt-6 flex justify-end">
                    <button
                      className="ny-secondary py-2 text-xs"
                      disabled={blocked}
                      onClick={() => void polish(chapter.number)}
                    >
                      <Sparkles size={14} />
                      {editingChapter === chapter.number
                        ? "소설 문장을 다듬고 있어요…"
                        : chapter.novelPolished
                          ? "AI로 소설 문장 다시 다듬기"
                          : "AI로 소설 문장 다듬기"}
                    </button>
                  </div>
                )}
              </article>
            ))}

            {!!readingStory?.chapters.length && (
              <button className="ny-primary" onClick={exportStory}>
                소설 내려받기 (.md)
              </button>
            )}
          </section>
        )}

        {/* LEGACY STUDIO */}
        {view === "legacy" && (
          <div>
            <button
              className="ny-secondary mb-5"
              onClick={() => setView("home")}
            >
              다음도 너로 돌아가기
            </button>
            {story ? (
              <p className="text-sm text-stone-400">
                진행 중인 이야기의 인물과 결말을 유지하기 위해 전용 화면에서
                이어가 주세요. 이전 창작 기능은 기존 프로젝트를 백업에서
                복원하면 사용할 수 있어요.
              </p>
            ) : (
              legacy
            )}
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-5xl px-5 py-8 text-xs text-stone-500">
        다음도 너 · 이어져도, 여기서 끝나도. 우리만의 이야기 한 편.
      </footer>
    </div>
  );
}
