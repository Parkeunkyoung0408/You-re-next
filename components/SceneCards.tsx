"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStudio } from "./StudioProvider";
import {
  DraftSchema,
  EVENT_LABELS,
  EventTypes,
  isDuplicate,
  type CardDraft,
  type SceneCard,
} from "@/lib/studio";
import { parseAssistantMessage, type ChatMessage } from "@/lib/persona";
import { jsonRequest, readImage } from "@/lib/clientMedia";
import { findCardAssetImpact } from "@/lib/mediaAssets";

export interface QuoteCandidate {
  key: string;
  messageId: string;
  speaker: string;
  start: number;
  end: number;
  text: string;
  kind: "dialogue" | "excerpt";
}

function extractQuoteCandidates(
  source: ChatMessage[],
  characterName: string,
): QuoteCandidate[] {
  const candidates: QuoteCandidate[] = [];
  const seenKeys = new Set<string>();

  for (const m of source) {
    const speaker = m.role === "user" ? "나" : characterName;
    const content = m.content;
    const moodHeaderMatch = content.match(
      /^\s*\[MOOD:[^\]]*\]\s*\n?/i,
    );
    const bodyStart = moodHeaderMatch ? moodHeaderMatch[0].length : 0;
    const nextFooterMatch = content.match(/\s*\[NEXT:[^\]]*\]\s*$/i);
    const bodyEnd =
      nextFooterMatch && nextFooterMatch.index !== undefined
        ? nextFooterMatch.index
        : content.length;

    // 1. Verbatim quoted dialogue substrings ("..." / “...”)
    const dialogueMatches = [...content.matchAll(/"[^"\n]+"|“[^”\n]+”/g)];
    for (const match of dialogueMatches) {
      const start = match.index!;
      const end = start + match[0].length;
      if (start < bodyStart || end > bodyEnd) continue;
      const key = `${m.id}:${start}:${end}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      candidates.push({
        key,
        messageId: m.id,
        speaker,
        start,
        end,
        text: match[0],
        kind: "dialogue",
      });
    }

    // 2. Also allow selecting the cleaned message body (or first 140 chars) for messages without quotes
    const rawTail = content.slice(bodyStart, bodyEnd);
    const leadingWs = rawTail.length - rawTail.trimStart().length;
    const start = bodyStart + leadingWs;
    const trimmed = content.slice(start, bodyEnd).trimEnd();
    if (trimmed.length > 0) {
      const snippet = trimmed.length > 140 ? trimmed.slice(0, 140) : trimmed;
      const end = start + snippet.length;
      const key = `${m.id}:${start}:${end}`;
      if (!seenKeys.has(key) && content.slice(start, end) === snippet) {
        seenKeys.add(key);
        candidates.push({
          key,
          messageId: m.id,
          speaker,
          start,
          end,
          text: snippet,
          kind: "excerpt",
        });
      }
    }
  }

  return candidates;
}

export function CardRecommendations() {
  const { state, setState } = useStudio();
  const [error, setError] = useState("");
  const running = useRef(false);

  useEffect(() => {
    if (
      !state.recommendations ||
      !state.persona ||
      state.suggestion ||
      running.current
    )
      return;
    const completed = state.messages.filter(
      (m, i) =>
        m.role === "assistant" &&
        m.status === "complete" &&
        i > 0 &&
        state.messages[i - 1].role === "user" &&
        !state.evaluatedIds.includes(m.id),
    );
    if (completed.length < 10) return;
    const ends = completed.slice(0, 10);
    const lastIndex = state.messages.findIndex((m) => m.id === ends.at(-1)!.id);
    const firstIndex = Math.max(
      0,
      state.messages.findIndex((m) => m.id === ends[0].id) - 1,
    );
    const source = state.messages
      .slice(firstIndex, lastIndex + 1)
      .filter((m) => m.status !== "streaming" && m.status !== "interrupted");
    const session = state.sessionId;
    running.current = true;
    setState((s) => ({
      ...s,
      evaluatedIds: [...s.evaluatedIds, ...ends.map((m) => m.id)],
    }));
    jsonRequest("/api/cards/suggest", {
      persona: state.persona,
      messages: source,
    })
      .then((data) => {
        if (!data.draft) return;
        const draft = DraftSchema.parse(data.draft);
        setState((s) =>
          s.sessionId !== session ||
          !s.recommendations ||
          isDuplicate(draft, session, [...s.cards, ...s.dismissed])
            ? s
            : { ...s, suggestion: draft },
        );
      })
      .catch((e) => setError(e instanceof Error ? e.message : "추천 실패"))
      .finally(() => {
        running.current = false;
      });
  }, [state, setState]);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
      <label className="flex cursor-pointer items-center gap-1.5">
        <input
          type="checkbox"
          className="accent-sky-400"
          checked={state.recommendations}
          onChange={(e) =>
            setState((s) => ({
              ...s,
              recommendations: e.target.checked,
              suggestion: e.target.checked ? s.suggestion : null,
            }))
          }
        />
        장면 자동 추천
      </label>
      <span className="hidden sm:inline">완료된 대화 10쌍마다 최대 1건 제안</span>
      {error && (
        <span role="status" className="text-amber-300">
          장면 추천을 건너뛰었어요. 직접 저장은 가능해요.{" "}
          <button
            type="button"
            className="underline"
            title={error}
            onClick={() => setError("")}
          >
            닫기
          </button>
        </span>
      )}
    </div>
  );
}

export function SceneCardSaveDialog({
  messageId,
  suggested,
  onClose,
}: {
  messageId: string;
  suggested?: CardDraft;
  onClose: () => void;
}) {
  const { state, setState } = useStudio();
  const rawEndIndex = state.messages.findIndex((m) => m.id === messageId);
  const endIndex = rawEndIndex >= 0 ? rawEndIndex : Math.max(0, state.messages.length - 1);

  const [startIndex, setStartIndex] = useState(() => {
    if (suggested) {
      const idx = state.messages.findIndex(
        (m) => m.id === suggested.sourceMessageIds[0],
      );
      if (idx >= 0 && idx <= endIndex) return idx;
    }
    return Math.max(0, endIndex - 1);
  });

  const source = useMemo(
    () =>
      state.messages
        .slice(startIndex, endIndex + 1)
        .filter((m) => m.status !== "streaming" && m.status !== "interrupted"),
    [state.messages, startIndex, endIndex],
  );

  const [title, setTitle] = useState(suggested?.title || "기억하고 싶은 순간");
  const [summary, setSummary] = useState(suggested?.summary || "");
  const [eventType, setEventType] = useState<CardDraft["eventType"]>(
    suggested?.eventType || "other",
  );
  const [quoteKey, setQuoteKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const quotes = useMemo(
    () =>
      extractQuoteCandidates(
        source,
        state.persona?.character.name || "캐릭터",
      ),
    [source, state.persona?.character.name],
  );

  const selectedQuote = quotes.find((q) => q.key === quoteKey);

  async function draft() {
    setBusy(true);
    setError("");
    try {
      const data = await jsonRequest("/api/cards/draft", {
        persona: state.persona,
        messages: source,
      });
      const d = DraftSchema.parse(data.draft);
      setTitle(d.title);
      setSummary(d.summary);
      setEventType(d.eventType);
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "초안 제안에 실패했어요."} 제목과 요약을 직접 입력해 저장할 수 있어요.`,
      );
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!state.persona) return;
    const parsedDraft = DraftSchema.safeParse({
      title: title.trim(),
      summary: summary.trim(),
      eventType,
      sourceMessageIds: source.map((m) => m.id),
    });
    if (!parsedDraft.success) {
      setError("제목과 원문 범위를 확인해 주세요.");
      return;
    }
    if (isDuplicate(parsedDraft.data, state.sessionId, state.cards)) {
      setError("같은 사건의 카드가 이미 있어요. 보관함에서 확인해 주세요.");
      return;
    }

    let verifiedQuote: SceneCard["quote"] | undefined;
    if (selectedQuote) {
      const targetMsg = source.find((m) => m.id === selectedQuote.messageId);
      if (
        !targetMsg ||
        selectedQuote.end <= selectedQuote.start ||
        targetMsg.content.slice(selectedQuote.start, selectedQuote.end) !==
          selectedQuote.text
      ) {
        setError("선택한 인용문이 원문 오프셋과 일치하지 않습니다.");
        return;
      }
      verifiedQuote = {
        messageId: selectedQuote.messageId,
        start: selectedQuote.start,
        end: selectedQuote.end,
        text: selectedQuote.text,
      };
    }

    const now = new Date().toISOString();
    const card: SceneCard = {
      ...parsedDraft.data,
      id: crypto.randomUUID(),
      sessionId: state.sessionId,
      personaVersion: state.personaVersion,
      personaSnapshot: structuredClone(state.persona),
      referenceImage: state.imageUrl,
      sourceMessagesSnapshot: structuredClone(source),
      quote: verifiedQuote,
      origin: suggested ? "suggested" : "manual",
      imageStatus: "idle",
      createdAt: now,
      updatedAt: now,
    };
    setState((s) => ({
      ...s,
      cards: [card, ...s.cards],
      suggestion: suggested ? null : s.suggestion,
    }));
    onClose();
  }

  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClose={onClose}
      className="studio-sheet overflow-auto border border-white/20 bg-[#10141c] p-5 text-slate-200 backdrop:bg-black/75 sm:w-[min(94vw,640px)] sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            이 순간을 장면 카드로 저장
          </h2>
          <p className="text-xs text-slate-400">
            텍스트 카드로 먼저 저장되며, 보관함에서 언제든 삽화를 생성·업로드할 수
            있어요.
          </p>
        </div>
        <button type="button" className="studio-button" onClick={onClose}>
          닫기
        </button>
      </div>

      <div className="mt-4 space-y-4">
        <label className="block text-sm">
          원문 대화 범위 시작 (총 {source.length}개 메시지 선택됨)
          <select
            className="studio-field mt-1"
            disabled={busy}
            value={startIndex}
            onChange={(e) => {
              const nextStart = Number(e.target.value);
              setStartIndex(nextStart);
              const nextSourceIds = new Set(
                state.messages.slice(nextStart, endIndex + 1).map((m) => m.id),
              );
              if (
                selectedQuote &&
                !nextSourceIds.has(selectedQuote.messageId)
              ) {
                setQuoteKey("");
              }
            }}
          >
            {state.messages.slice(0, endIndex + 1).map((m, i) => (
              <option key={m.id} value={i}>
                #{i + 1} {m.role === "user" ? "나" : state.persona?.character.name}
                : {parseAssistantMessage(m.content).cleanText.slice(0, 48)}
              </option>
            ))}
          </select>
        </label>

        <div className="max-h-36 space-y-2 overflow-auto rounded-lg border border-white/10 bg-black/25 p-3 text-xs">
          {source.map((m) => (
            <p key={m.id} className="leading-relaxed">
              <b className="text-sky-300">
                {m.role === "user" ? "나" : state.persona?.character.name}
              </b>{" "}
              <span className="text-slate-200">
                {parseAssistantMessage(m.content).cleanText}
              </span>
            </p>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="studio-button"
            disabled={busy || source.length === 0}
            onClick={draft}
          >
            {busy ? "초안 만드는 중…" : "AI로 제목·요약 제안받기"}
          </button>
          <span className="text-[11px] text-slate-400">
            실패해도 아래 입력란에 직접 작성해 저장할 수 있어요.
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm sm:col-span-2">
            제목
            <input
              className="studio-field mt-1"
              maxLength={40}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            사건 유형
            <select
              className="studio-field mt-1"
              value={eventType}
              onChange={(e) =>
                setEventType(e.target.value as CardDraft["eventType"])
              }
            >
              {EventTypes.map((t) => (
                <option key={t} value={t}>
                  {EVENT_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block text-sm">
          <span className="flex items-center gap-2">
            장면 요약
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
              {suggested ? "AI 추천 초안 · 수정 가능" : "요약문 (원문 인용과 별도)"}
            </span>
          </span>
          <textarea
            className="studio-field mt-1"
            maxLength={300}
            rows={3}
            placeholder="이 순간의 상황과 감정을 짧게 남겨두세요."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>

        <label className="block text-sm">
          <span className="flex items-center gap-2">
            실제 원문 인용 선택
            <span className="rounded bg-sky-400/15 px-1.5 py-0.5 text-[10px] text-sky-200">
              원문 일치 검증됨
            </span>
          </span>
          <select
            className="studio-field mt-1"
            value={quoteKey}
            onChange={(e) => setQuoteKey(e.target.value)}
          >
            <option value="">인용 없이 저장</option>
            {quotes.map((q) => (
              <option key={q.key} value={q.key}>
                [{q.kind === "dialogue" ? "대사" : "발췌"} · {q.speaker}]{" "}
                {q.text.slice(0, 72)}
              </option>
            ))}
          </select>
        </label>

        {selectedQuote && (
          <blockquote className="rounded-lg border-l-2 border-sky-400 bg-sky-400/5 px-3 py-2 text-xs text-slate-200">
            <span className="mb-1 block text-[10px] font-semibold text-sky-300">
              실제 원문 인용 · {selectedQuote.speaker}
            </span>
            {selectedQuote.text}
          </blockquote>
        )}

        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-white/10 pt-3">
          <button type="button" className="studio-button" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="studio-button border-sky-400/50 bg-sky-400/20 font-medium text-sky-100"
            disabled={busy || !title.trim() || source.length === 0}
            onClick={save}
          >
            텍스트 카드로 저장
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function SceneCardDetail({
  card,
  onBack,
  onClose,
  onGoToNovel,
  onShowMessage,
}: {
  card: SceneCard;
  onBack: () => void;
  onClose: () => void;
  onGoToNovel: () => void;
  onShowMessage: (id: string) => void;
}) {
  const { state, setState, generatingCardIds, generateCardIllustration } =
    useStudio();
  const [showContextForm, setShowContextForm] = useState(false);
  const [context, setContext] = useState(
    `장소: ${card.personaSnapshot.visualCues.background}\n시간·조명: ${card.personaSnapshot.visualCues.lightingMood}\n의상: ${card.personaSnapshot.visualCues.outfit}`,
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const isGenerating =
    card.imageStatus === "generating" || generatingCardIds.includes(card.id);
  const deleteImpact = useMemo(
    () => findCardAssetImpact(state, card.id),
    [state, card.id],
  );

  const patch = (changes: Partial<SceneCard>) =>
    setState((s) => ({
      ...s,
      cards: s.cards.map((c) =>
        c.id === card.id
          ? { ...c, ...changes, updatedAt: new Date().toISOString() }
          : c,
      ),
    }));

  const quoteSpeaker = card.quote
    ? card.sourceMessagesSnapshot.find((m) => m.id === card.quote!.messageId)
        ?.role === "user"
      ? "나"
      : card.personaSnapshot.character.name
    : null;

  const canJumpToChat = state.messages.some(
    (m) => m.id === card.sourceMessageIds.at(-1),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <button type="button" className="studio-button" onClick={onBack}>
          ← 보관함 목록
        </button>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-0.5 text-sky-200">
            {EVENT_LABELS[card.eventType]}
          </span>
          <span>{new Date(card.createdAt).toLocaleDateString("ko-KR")}</span>
          <span>
            {card.origin === "suggested" ? "자동 추천 저장" : "직접 저장"}
          </span>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-12">
        {/* Left: Illustration preview & controls */}
        <div className="space-y-3 md:col-span-5">
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#090B0F]">
            <img
              src={card.candidate || card.image || card.referenceImage}
              alt={
                card.candidate
                  ? "새 삽화 후보"
                  : card.image
                    ? card.title
                    : "텍스트 카드 · 캐릭터 원본 이미지"
              }
              className="aspect-[4/3] w-full object-cover object-top"
            />
            <span className="absolute left-2.5 top-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-slate-100 backdrop-blur-sm">
              {isGenerating
                ? "삽화 생성 중…"
                : card.candidate
                  ? "새 후보 · 확정 전 (기존 이미지 유지됨)"
                  : card.image
                    ? "확정 삽화"
                    : "텍스트 전용 카드 (원본 참고 이미지)"}
            </span>
          </div>

          {card.candidate && (
            <div className="rounded-xl border border-sky-400/30 bg-sky-400/10 p-3 text-xs">
              <p className="mb-2 text-sky-100">
                새 삽화 후보가 도착했어요. 확정하기 전까지 기존 삽화는 유지됩니다.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="studio-button border-sky-400/60 bg-sky-400/20 text-white"
                  onClick={() =>
                    patch({
                      image: card.candidate,
                      candidate: undefined,
                      imageStatus: "ready",
                      error: undefined,
                    })
                  }
                >
                  이 삽화 사용
                </button>
                <button
                  type="button"
                  className="studio-button"
                  onClick={() =>
                    patch({
                      candidate: undefined,
                      imageStatus: card.image ? "ready" : "idle",
                    })
                  }
                >
                  후보 버리기
                </button>
              </div>
            </div>
          )}

          {isGenerating && (
            <p
              role="status"
              className="rounded-lg border border-sky-400/25 bg-sky-400/5 px-3 py-2 text-xs text-sky-200"
            >
              장면 삽화를 그리는 중입니다. 이 창을 닫고 채팅을 계속해도 백그라운드에서
              완료됩니다.
            </p>
          )}

          {card.error && (
            <p role="alert" className="text-xs text-rose-300">
              {card.error} 텍스트 카드와 기존 확정 삽화는 안전하게 보존되어 있어요.
            </p>
          )}
          {uploadError && (
            <p role="alert" className="text-xs text-rose-300">
              {uploadError}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="studio-button"
              disabled={isGenerating}
              onClick={() => setShowContextForm((v) => !v)}
            >
              {isGenerating
                ? "이미지 생성 중…"
                : card.imageStatus === "failed"
                  ? "장면 그리기 다시 시도"
                  : card.image
                    ? "다시 생성"
                    : "장면 그리기"}
            </button>
            <label className="studio-button cursor-pointer">
              직접 올리기
              <input
                aria-label="카드 삽화 업로드"
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={isGenerating}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setUploadError("");
                  try {
                    patch({
                      candidate: await readImage(file, "illustration"),
                      imageStatus: "ready",
                      error: undefined,
                    });
                  } catch (err) {
                    setUploadError(
                      err instanceof Error ? err.message : "업로드 실패",
                    );
                  }
                }}
              />
            </label>
          </div>

          {showContextForm && (
            <div className="rounded-xl border border-sky-400/30 bg-[#090B0F] p-3">
              <label className="block text-xs text-slate-300">
                장소·시간·의상 확인 (외형 고정 단서와 함께 전송)
                <textarea
                  className="studio-field mt-1.5 text-xs"
                  rows={4}
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                />
              </label>
              <p className="my-2 text-[11px] text-slate-400">
                단일 재시도로 실행되며 기존 확정 삽화·대화·요약·호감도는 변하지
                않습니다.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="studio-button border-sky-400/50 bg-sky-400/15 text-sky-100"
                  disabled={isGenerating}
                  onClick={() => {
                    setShowContextForm(false);
                    void generateCardIllustration(card, context);
                  }}
                >
                  확인하고 생성
                </button>
                <button
                  type="button"
                  className="studio-button"
                  onClick={() => setShowContextForm(false)}
                >
                  취소
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Structured summary vs verbatim quote & actions */}
        <div className="space-y-4 md:col-span-7">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs text-slate-400 sm:col-span-2">
              카드 제목
              <input
                aria-label="카드 제목"
                className="studio-field mt-1 font-semibold"
                maxLength={40}
                value={card.title}
                onChange={(e) =>
                  patch({ title: e.target.value || "제목 없는 장면" })
                }
              />
            </label>
            <label className="block text-xs text-slate-400">
              사건 유형
              <select
                aria-label="사건 유형"
                className="studio-field mt-1"
                value={card.eventType}
                onChange={(e) =>
                  patch({
                    eventType: e.target.value as CardDraft["eventType"],
                  })
                }
              >
                {EventTypes.map((t) => (
                  <option key={t} value={t}>
                    {EVENT_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs text-slate-400">
            <span className="flex items-center gap-2">
              장면 요약
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                {card.origin === "suggested"
                  ? "AI 제안 요약 (편집 가능)"
                  : "요약문"}
              </span>
            </span>
            <textarea
              aria-label="카드 요약"
              className="studio-field mt-1"
              rows={3}
              maxLength={300}
              value={card.summary}
              onChange={(e) => patch({ summary: e.target.value })}
            />
          </label>

          {card.quote ? (
            <div className="rounded-xl border border-sky-400/25 bg-sky-400/5 p-3.5">
              <div className="mb-1.5 flex items-center gap-2 text-[11px] font-medium text-sky-300">
                <span className="rounded bg-sky-400/20 px-1.5 py-0.5">
                  실제 원문 인용
                </span>
                <span>화자: {quoteSpeaker}</span>
              </div>
              <blockquote className="border-l-2 border-sky-400 pl-3 text-sm leading-relaxed text-slate-100">
                {card.quote.text}
              </blockquote>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              선택된 원문 인용이 없습니다. 아래 저장 당시 원문에서 전체 대화를
              확인할 수 있어요.
            </p>
          )}

          <details className="rounded-xl border border-white/10 bg-[#090B0F] p-3 text-xs text-slate-300">
            <summary className="cursor-pointer font-medium text-slate-200">
              저장 당시 원문 대화 보기 ({card.sourceMessagesSnapshot.length}개
              메시지)
            </summary>
            <div className="mt-2.5 max-h-48 space-y-2 overflow-auto border-t border-white/10 pt-2.5">
              {card.sourceMessagesSnapshot.map((m) => (
                <p key={m.id} className="leading-relaxed">
                  <b className="text-sky-300">
                    {m.role === "user"
                      ? "나"
                      : card.personaSnapshot.character.name}
                  </b>{" "}
                  {parseAssistantMessage(m.content).cleanText}
                </p>
              ))}
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              className="studio-button"
              disabled={!canJumpToChat}
              onClick={() => {
                onClose();
                onShowMessage(card.sourceMessageIds.at(-1)!);
              }}
            >
              채팅 원문 위치로 이동
            </button>
            <button
              type="button"
              className="studio-button"
              disabled={!card.image}
              title={
                card.image
                  ? "웹소설 편집 화면에서 이 카드 삽화를 배치할 수 있어요."
                  : "삽화가 확정된 카드만 웹소설 삽화로 배치할 수 있어요."
              }
              onClick={() => {
                onClose();
                onGoToNovel();
              }}
            >
              웹소설 삽화로 사용
            </button>
            <button
              type="button"
              className="studio-button ml-auto border-rose-400/30 text-rose-200 hover:border-rose-400/60"
              onClick={() => setShowDeleteConfirm((v) => !v)}
            >
              카드 삭제
            </button>
          </div>

          {showDeleteConfirm && (
            <div
              role="alertdialog"
              aria-label="카드 삭제 영향 확인"
              className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3.5 text-xs text-rose-100"
            >
              <p className="font-semibold">이 장면 카드를 삭제할까요?</p>
              {deleteImpact.linkedScenes.length > 0 ? (
                <p className="mt-1.5 leading-relaxed text-rose-200">
                  현재 웹소설{" "}
                  {deleteImpact.linkedScenes
                    .map((s) => `SCENE ${s.index}(${s.subheading})`)
                    .join(", ")}
                  에 이 카드가 연결되어 있습니다. 카드를 삭제해도 웹소설에 배치된
                  삽화 이미지는 그대로 보호되며 카드 연결 표시만 해제됩니다.
                </p>
              ) : deleteImpact.imageSharedElsewhere ? (
                <p className="mt-1.5 text-rose-200">
                  이 카드의 이미지는 다른 항목에서도 참조 중이므로 참조 자산은
                  유지됩니다.
                </p>
              ) : (
                <p className="mt-1.5 text-rose-200">
                  삭제 시 카드 요약과 인용 기록이 제거됩니다. (원본 대화 로그는
                  유지됩니다.)
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="studio-button border-rose-400/60 bg-rose-500/25 text-white"
                  onClick={() => {
                    setState((s) => ({
                      ...s,
                      cards: s.cards.filter((c) => c.id !== card.id),
                      novel: s.novel
                        ? {
                            ...s.novel,
                            scenes: s.novel.scenes.map((scene) =>
                              scene.cardId === card.id
                                ? { ...scene, cardId: undefined }
                                : scene,
                            ),
                          }
                        : null,
                    }));
                    onBack();
                  }}
                >
                  영향 확인 후 삭제
                </button>
                <button
                  type="button"
                  className="studio-button"
                  onClick={() => setShowDeleteConfirm(false)}
                >
                  취소
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SceneCardLibrary({
  onClose,
  onGoToNovel,
  onShowMessage,
}: {
  onClose: () => void;
  onGoToNovel: () => void;
  onShowMessage: (id: string) => void;
}) {
  const { state, generatingCardIds } = useStudio();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [mediaFilter, setMediaFilter] = useState<
    "all" | "illustrated" | "text"
  >("all");
  const [eventFilter, setEventFilter] = useState<string>("all");

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const activeCard = activeCardId
    ? state.cards.find((c) => c.id === activeCardId) ?? null
    : null;

  const filteredCards = useMemo(
    () =>
      state.cards.filter((card) => {
        if (mediaFilter === "illustrated" && !card.image) return false;
        if (mediaFilter === "text" && card.image) return false;
        if (eventFilter !== "all" && card.eventType !== eventFilter)
          return false;
        return true;
      }),
    [state.cards, mediaFilter, eventFilter],
  );

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClose={onClose}
      className="studio-sheet overflow-auto border border-white/20 bg-[#10141c] p-5 text-slate-200 backdrop:bg-black/75 sm:w-[min(96vw,1000px)] sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">
            장면 카드 보관함{" "}
            <span className="text-sky-300">{state.cards.length}</span>
          </h2>
          <p className="text-xs text-slate-400">
            이 브라우저 IndexedDB에 저장됩니다. 데이터 삭제 전 프로젝트 ZIP
            백업을 내려받으세요.
          </p>
        </div>
        <button type="button" className="studio-button" onClick={onClose}>
          닫기
        </button>
      </div>

      <div className="mt-4">
        {activeCard ? (
          <SceneCardDetail
            key={activeCard.id}
            card={activeCard}
            onBack={() => setActiveCardId(null)}
            onClose={onClose}
            onGoToNovel={onGoToNovel}
            onShowMessage={onShowMessage}
          />
        ) : (
          <>
            {state.cards.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#090B0F] p-2.5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "all", label: `전체 (${state.cards.length})` },
                      {
                        id: "illustrated",
                        label: `삽화 확정 (${state.cards.filter((c) => Boolean(c.image)).length})`,
                      },
                      {
                        id: "text",
                        label: `텍스트 카드 (${state.cards.filter((c) => !c.image).length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMediaFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1 transition ${
                        mediaFilter === tab.id
                          ? "bg-sky-400/20 text-sky-100"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="사건 유형 필터"
                  className="rounded-lg border border-white/15 bg-[#10141C] px-2.5 py-1 text-xs text-slate-200"
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                >
                  <option value="all">모든 사건 유형</option>
                  {EventTypes.map((t) => (
                    <option key={t} value={t}>
                      {EVENT_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!state.cards.length ? (
              <p className="py-12 text-center text-sm text-slate-400">
                대화에서 ‘이 장면 저장’을 눌러 첫 장면 카드를 남겨보세요.
              </p>
            ) : !filteredCards.length ? (
              <p className="py-10 text-center text-sm text-slate-400">
                선택한 필터에 해당하는 장면 카드가 없습니다.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCards.map((card) => {
                  const isGenerating =
                    card.imageStatus === "generating" ||
                    generatingCardIds.includes(card.id);
                  return (
                    <article
                      key={card.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0B0E14]/90 transition hover:border-sky-400/40"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveCardId(card.id)}
                        className="group relative block text-left"
                      >
                        <img
                          src={card.candidate || card.image || card.referenceImage}
                          alt={card.title}
                          loading="lazy"
                          className="aspect-[4/3] w-full object-cover object-top transition group-hover:brightness-105"
                        />
                        <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-medium text-slate-100">
                          {isGenerating
                            ? "생성 중…"
                            : card.candidate
                              ? "후보 확인 대기"
                              : card.image
                                ? "삽화 확정"
                                : "텍스트 카드"}
                        </span>
                      </button>

                      <div className="flex flex-1 flex-col gap-2 p-3.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-sky-300">
                          <span>{EVENT_LABELS[card.eventType]}</span>
                          <span className="text-slate-500">
                            {new Date(card.createdAt).toLocaleDateString("ko-KR")}
                          </span>
                        </div>
                        <h3 className="line-clamp-1 text-sm font-semibold text-white">
                          {card.title}
                        </h3>
                        {card.summary && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                            {card.summary}
                          </p>
                        )}
                        {card.quote && (
                          <blockquote className="line-clamp-2 border-l-2 border-sky-400/70 pl-2 text-[11px] italic text-slate-400">
                            {card.quote.text}
                          </blockquote>
                        )}
                        {card.error && (
                          <p className="text-[11px] text-rose-300">
                            {card.error}
                          </p>
                        )}
                        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                          <button
                            type="button"
                            className="studio-button flex-1"
                            onClick={() => setActiveCardId(card.id)}
                          >
                            상세 · 삽화 관리
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
