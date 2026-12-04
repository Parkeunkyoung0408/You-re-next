"use client";

import { toNovelMemory } from "@/lib/dating/memoryText";
import { useEffect, useRef, useState } from "react";
import { getEpisodeScenario } from "@/lib/dating/characters";
import {
  MOOD_SIGNAL_META,
  parseDatingReply,
} from "@/lib/dating/engine";
import {
  AnimatedGradientText,
  BlurFade,
  BorderBeam,
  ShimmerButton,
  ShineBorder,
} from "@/components/ui/magic-ui";
import {
  MAX_TURNS_PER_EPISODE,
  MAX_USER_MESSAGE_LENGTH,
  type DatingCharacter,
  type DatingSession,
  type MoodSignal,
} from "@/lib/dating/types";

interface EpisodeChatProps {
  character: DatingCharacter;
  session: DatingSession;
  moodSignal: MoodSignal;
  suggestedReplies?: string[];
  sending: boolean;
  finalizing: boolean;
  demoMode: boolean;
  error: string;
  quotaHit: boolean;
  hasFinalizedCard: boolean;
  onSendMessage: (text: string) => void;
  onFinalChoice: (wantsNextDate: boolean) => void;
  onOpenResultCard: () => void;
  onOpenRevealAgain?: () => void;
  onBackToGallery: () => void;
  onSwitchToDemoMode: () => void;
}

export default function EpisodeChat({
  character,
  session,
  moodSignal,
  suggestedReplies = [],
  sending,
  finalizing,
  demoMode,
  error,
  quotaHit,
  hasFinalizedCard,
  onSendMessage,
  onFinalChoice,
  onOpenResultCard,
  onOpenRevealAgain,
  onBackToGallery,
  onSwitchToDemoMode,
}: EpisodeChatProps) {
  const [input, setInput] = useState("");
  const [showMission, setShowMission] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scenario = getEpisodeScenario(character, session.episode);
  const moodMeta = MOOD_SIGNAL_META[moodSignal];
  const isRevealed = Boolean(
    session.isCharacterRevealed,
  );
  const isForcedExit =
    Boolean(session.isForcedExit) || session.endingType === "FORCED_EXIT";
  const isEarlyMatch = session.endingType === "EARLY_MATCH";
  const isEpisodeEnd =
    isForcedExit || isEarlyMatch || session.turn >= MAX_TURNS_PER_EPISODE;
  const remainingTurns = Math.max(0, MAX_TURNS_PER_EPISODE - session.turn);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session.history.length, sending, isEpisodeEnd]);

  const handleSubmit = (text = input) => {
    const trimmed = text.trim().slice(0, MAX_USER_MESSAGE_LENGTH);
    if (!trimmed || sending || finalizing || isEpisodeEnd) return;
    setInput("");
    onSendMessage(trimmed);
  };

  return (
    <BlurFade className="mx-auto max-w-4xl">
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-zinc-950/85 shadow-2xl backdrop-blur-xl">
        <BorderBeam
          size={220}
          duration={14}
          colorFrom="#fe8fb5"
          colorTo="#9c40ff"
        />

        {/* Top Episode Stage Header */}
        <div className="relative z-10 border-b border-white/[0.08] bg-[#09090B]/85 px-4 py-4 backdrop-blur-xl sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={sending || finalizing}
                onClick={onBackToGallery}
                className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
                title="블라인드 로비로 돌아가기"
              >
                로비
              </button>

              {/* Character Avatar */}
              <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-white/[0.16] bg-zinc-900">
                <img
                  src={
                    isRevealed
                      ? character.portraitUrl
                      : character.blindPortraitUrl
                  }
                  alt={
                    isRevealed
                      ? character.name
                      : `${character.name} 블라인드 실루엣`
                  }
                  onError={(e) => {
                    e.currentTarget.src = character.fallbackPortraitUrl;
                  }}
                  className={`h-full w-full object-cover object-top transition duration-700 ${
                    isRevealed ? "" : "scale-110 brightness-95"
                  }`}
                />
                {!isRevealed && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                    <span className="font-mono text-[8px] font-semibold tracking-wider text-zinc-200">
                      BLIND
                    </span>
                  </div>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-zinc-200">
                    EP.0{session.episode} · {scenario.stageTag}
                  </span>
                  <h2 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                    {character.name}
                  </h2>
                  {!isRevealed ? (
                    <span className="rounded-full border border-white/[0.12] bg-black/50 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                      얼굴 비공개
                    </span>
                  ) : (
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                      대면 공개
                    </span>
                  )}
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                  <span>{scenario.title}</span>
                  <span className="text-zinc-600">/</span>
                  <span className="text-zinc-500">{scenario.timeAndWeather}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Atmospheric Mood Indicator */}
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${moodMeta.auraClass}`}
                title={moodMeta.sublabel}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${moodMeta.dotClass} animate-pulse`}
                />
                {moodMeta.label}
              </div>

              <button
                type="button"
                onClick={() => setShowMission((v) => !v)}
                className="rounded-full border border-white/[0.12] bg-white/[0.03] px-3 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
              >
                {showMission ? "가이드 닫기" : "상황 가이드"}
              </button>
            </div>
          </div>

          {/* 6-Turn Progress Bar */}
          <div className="mt-4 flex items-center gap-3">
            <div className="grid flex-1 grid-cols-6 gap-1.5">
              {Array.from({ length: MAX_TURNS_PER_EPISODE }).map((_, idx) => {
                const filled = idx < session.turn;
                const isNext = idx === session.turn && !isEpisodeEnd;
                return (
                  <div
                    key={idx}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      isEarlyMatch && filled
                        ? "bg-amber-300 shadow-[0_0_10px_rgba(255,170,64,0.65)]"
                        : filled
                          ? "bg-gradient-to-r from-[#fe8fb5] to-[#9c40ff] shadow-[0_0_10px_rgba(254,143,181,0.45)]"
                          : isNext
                            ? "bg-white/25"
                            : "bg-white/[0.08]"
                    }`}
                  />
                );
              })}
            </div>
            <span className="shrink-0 font-mono text-[11px] font-medium text-zinc-400">
              {hasFinalizedCard
                ? `EP.0${session.episode} DONE`
                : isForcedExit
                  ? "FORCED EXIT"
                  : isEarlyMatch
                    ? `FIRST MOVE (${session.turn}T)`
                    : isEpisodeEnd
                      ? "6 / 6 · FINAL"
                      : `${session.turn} / ${MAX_TURNS_PER_EPISODE} (${remainingTurns}턴 남음)`}
            </span>
          </div>

          {/* Expandable Episode Mission & Blind Hints Drawer */}
          {showMission && (
            <div className="mt-3.5 rounded-2xl border border-white/[0.08] bg-black/55 p-4 text-xs text-zinc-300">
              <div className="space-y-2">
                <p className="font-semibold text-white">
                  이번 에피소드 포인트 — {scenario.subtitle}
                </p>
                <ul className="space-y-1 text-[11px] text-zinc-400">
                  {scenario.missions.map((m, i) => (
                    <li key={m} className="flex items-start gap-2">
                      <span className="font-mono text-[10px] text-zinc-500">
                        0{i + 1}
                      </span>
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
                {!isRevealed && (
                  <p className="border-t border-white/[0.07] pt-2 text-[11px] text-zinc-300">
                    <span className="mr-1.5 font-mono text-[10px] text-[#fe8fb5]">
                      HINT
                    </span>
                    블라인드 힌트: {character.sensoryHints.join(" · ")}
                  </p>
                )}
                <p className="text-[11px] text-zinc-500">
                  TIP: 4~5턴 안에 호감도가 크게 폭발하면 6턴을 기다리지 않고
                  상대가 먼저 애프터를 신청하는 히든 엔딩(FIRST MOVE)이 열립니다.
                </p>
              </div>

              {session.episode > 1 && toNovelMemory(session.memorySummary) && (
                <div className="mt-3 rounded-xl border border-[#fe8fb5]/20 bg-[#fe8fb5]/[0.05] px-3 py-2.5">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-[#fe8fb5]">
                    지난 만남에서 이어진 기억
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
                    {toNovelMemory(session.memorySummary)}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scene Opening Strip */}
        <div className="relative z-10 border-b border-white/[0.06] bg-white/[0.02] px-4 py-2.5 text-center text-[11px] text-zinc-400 sm:px-6">
          <strong className="font-medium text-zinc-200">
            {scenario.location}
          </strong>
          {" — "}
          {scenario.missionSummary}
        </div>

        {/* Message Feed */}
        <div className="relative z-10 h-[52vh] min-h-[340px] max-h-[540px] space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {session.history.map((item, idx) => {
            const isModel = item.role === "model";
            if (!isModel) {
              return (
                <div key={idx} className="ny-bubble-enter flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-white px-4 py-3 text-sm leading-relaxed text-zinc-950 shadow-lg sm:max-w-[74%]">
                    {item.text}
                  </div>
                </div>
              );
            }

            const segments = parseDatingReply(item.text);
            return (
              <div
                key={idx}
                className="ny-bubble-enter flex items-start gap-3"
              >
                <div className="relative mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-full border border-white/[0.14] bg-zinc-900">
                  <img
                    src={
                      isRevealed
                        ? character.portraitUrl
                        : character.blindPortraitUrl
                    }
                    alt={character.name}
                    onError={(e) => {
                      e.currentTarget.src = character.fallbackPortraitUrl;
                    }}
                    className={`h-full w-full object-cover object-top transition duration-700 ${
                      isRevealed ? "" : "scale-110 brightness-95"
                    }`}
                  />
                </div>
                <div className="max-w-[84%] space-y-1.5 sm:max-w-[76%]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-zinc-200">
                      {character.name}
                    </span>
                    {!isRevealed && idx === 0 && (
                      <span className="rounded-full border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                        블라인드 너머의 목소리
                      </span>
                    )}
                    {idx === 0 && session.episode > 1 && session.memorySummary && (
                      <span className="rounded-full border border-[#fe8fb5]/25 bg-[#fe8fb5]/10 px-2 py-0.5 text-[10px] text-pink-200">
                        이전 화 기억 반영
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 rounded-2xl rounded-tl-sm border border-white/[0.09] bg-zinc-900/90 px-4 py-3 text-sm leading-relaxed text-zinc-100 shadow-lg">
                    {segments.map((seg, sIdx) =>
                      seg.type === "action" ? (
                        <p
                          key={sIdx}
                          className="text-xs italic leading-relaxed text-zinc-400"
                        >
                          ({seg.text})
                        </p>
                      ) : (
                        <p key={sIdx} className="whitespace-pre-wrap">
                          {seg.text}
                        </p>
                      ),
                    )}
                  </div>
                  {item.turnThought && (
                    <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-300">
                      <span className="shrink-0 text-[10px] font-semibold tracking-wide text-amber-300">
                        속마음
                      </span>
                      <span className="italic text-zinc-300">
                        “{item.turnThought}”
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="ny-bubble-enter flex items-start gap-3">
              <div className="relative mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-full border border-white/[0.14] bg-zinc-900">
                <img
                  src={
                    isRevealed
                      ? character.portraitUrl
                      : character.blindPortraitUrl
                  }
                  alt={character.name}
                  onError={(e) => {
                    e.currentTarget.src = character.fallbackPortraitUrl;
                  }}
                  className={`h-full w-full object-cover object-top ${
                    isRevealed ? "" : "scale-110 brightness-95"
                  }`}
                />
              </div>
              <div className="rounded-2xl rounded-tl-sm border border-white/[0.09] bg-zinc-900/85 px-4 py-3 text-xs text-zinc-400">
                <div className="flex items-center gap-2.5">
                  <span className="ny-typing-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span>
                    {session.turn === MAX_TURNS_PER_EPISODE - 1
                      ? `${character.name}이(가) 마지막 인사를 고르고 있어요...`
                      : `${character.name}이(가) 답장을 적고 있어요...`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Turn 0 Quick Starter Chips */}
          {!sending && session.turn === 0 && (
            <div className="pt-2">
              <p className="mb-2 text-[11px] text-zinc-500">
                자유롭게 대사를 입력하거나, 아래 예시를 눌러 바로 대화를 시작해
                보세요 (150자 이내)
              </p>
              <div className="flex flex-wrap gap-2">
                {scenario.starterSuggestions.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleSubmit(chip)}
                    className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-left text-xs text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
                  >
                    “{chip}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Mid-conversation Dynamic Reply Ideas */}
          {!sending &&
            !isEpisodeEnd &&
            session.turn > 0 &&
            suggestedReplies.length > 0 && (
              <div className="pt-1">
                <p className="mb-1.5 text-[10px] text-zinc-500">
                  추천 응답 (눌러서 바로 보내기 · 직접 입력도 가능)
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestedReplies.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleSubmit(chip)}
                      className="rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-left text-xs text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
                    >
                      “{chip}”
                    </button>
                  ))}
                </div>
              </div>
            )}

          <div ref={bottomRef} />
        </div>

        {/* Error / Quota Alert */}
        {error && (
          <div className="relative z-10 mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-100 sm:mx-6">
            <span>{error}</span>
            {quotaHit && !demoMode && (
              <button
                type="button"
                onClick={onSwitchToDemoMode}
                className="rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200"
              >
                무료 체험 모드로 이어가기
              </button>
            )}
          </div>
        )}

        {/* Bottom Dock */}
        <div className="relative z-10 border-t border-white/[0.08] bg-[#09090B]/90 p-4 sm:px-6 sm:py-5">
          {isForcedExit ? (
            <div className="space-y-4 text-center">
              <div className="space-y-1.5">
                <span className="inline-block rounded-full border border-rose-400/35 bg-rose-500/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-rose-200">
                  FORCED EXIT · 만남 조기 종료
                </span>
                <h3 className="pt-1 text-xl font-semibold tracking-tight text-white">
                  {character.name}이(가) 먼저 자리를 떠났어요
                </h3>
                <p className="text-xs text-zinc-400">
                  {!isRevealed
                    ? "블라인드 해제에 실패했어요. 애프터 노트를 확인하거나 다른 인연을 알아보세요."
                    : "이번 시즌의 인연은 여기서 마무리되었습니다. 애프터 노트를 확인하거나 다른 인연을 만나보세요."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {hasFinalizedCard && (
                  <ShimmerButton type="button" onClick={onOpenResultCard}>
                    애프터 노트 & 결과 카드 보기
                  </ShimmerButton>
                )}
                <button
                  type="button"
                  onClick={onBackToGallery}
                  className="ny-secondary"
                >
                  다른 인연 만나기
                </button>
              </div>
            </div>
          ) : isEarlyMatch ? (
            <div className="space-y-4 text-center">
              <div className="space-y-1.5">
                <span className="inline-block rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-amber-200">
                  FIRST MOVE · 조기 매칭 히든 엔딩 달성
                </span>
                <h3 className="pt-1 text-xl font-semibold tracking-tight text-white">
                  <AnimatedGradientText>
                    {character.name}이(가) 먼저 애프터를 신청했어요
                  </AnimatedGradientText>
                </h3>
                <p className="text-xs text-zinc-400">
                  {session.episode === 1
                    ? "6턴을 채우기도 전에 마음이 통했어요. 블라인드가 걷히며 정식 비주얼이 해금되었습니다."
                    : "폭발적인 티키타카로 히든 엔딩이 열렸어요. 속마음 결과 카드를 확인해 보세요."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {session.episode === 1 && onOpenRevealAgain && (
                  <button
                    type="button"
                    onClick={onOpenRevealAgain}
                    className="ny-secondary"
                  >
                    비주얼 공개 다시 보기
                  </button>
                )}
                <ShimmerButton
                  type="button"
                  onClick={onOpenResultCard}
                  className="min-w-[210px]"
                >
                  히든 엔딩 결과 카드 보기
                </ShimmerButton>
              </div>
            </div>
          ) : isEpisodeEnd ? (
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-black/50 p-5 text-center">
              <ShineBorder shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]} />
              {!isRevealed && (
                <div className="pointer-events-none absolute inset-0 opacity-25">
                  <img
                    src={character.blindPortraitUrl}
                    alt=""
                    className="h-full w-full scale-105 object-cover object-top"
                  />
                </div>
              )}
              <div className="relative z-10 space-y-4">
                <div className="space-y-1.5">
                  <span className="inline-block rounded-full border border-white/[0.14] bg-white/[0.05] px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-200">
                    {!isRevealed
                      ? "BLIND FINALE · 비주얼 공개 최종 선택"
                      : "ENDING SIGNAL · 최종 선택의 순간"}
                  </span>
                  <h3 className="pt-1 text-xl font-semibold tracking-tight text-white">
                    {!isRevealed
                      ? `${character.name}의 블라인드를 걷어내고 얼굴을 확인해 볼까요?`
                      : session.episode === 3
                        ? `${character.name}과의 세 번의 만남, 최종 커플을 선택할까요?`
                        : `${character.name}과 다음 에피소드에서도 만나고 싶나요?`}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {hasFinalizedCard
                      ? "최종 선택이 완료되었어요. 속마음 결과 카드를 다시 열어볼 수 있습니다."
                      : !isRevealed
                        ? "쌍방 매칭에 성공하면 블러가 서서히 걷히며 캐릭터의 정식 비주얼이 공개됩니다."
                        : "선택을 확정하면 상대의 속마음 결과 카드와 매칭 여부가 공개됩니다."}
                  </p>
                </div>

                {hasFinalizedCard ? (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <ShimmerButton
                      type="button"
                      onClick={onOpenResultCard}
                      className="min-w-[210px]"
                    >
                      속마음 결과 카드 보기
                    </ShimmerButton>
                    <button
                      type="button"
                      onClick={onBackToGallery}
                      className="ny-secondary"
                    >
                      다른 인연 탐색
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <ShimmerButton
                      type="button"
                      disabled={finalizing}
                      onClick={() => onFinalChoice(true)}
                      className="w-full min-w-[220px] py-3.5 text-sm sm:w-auto"
                    >
                      {finalizing
                        ? "마음 확인 중..."
                        : "다음에도 너 (애프터 신청)"}
                    </ShimmerButton>
                    <button
                      type="button"
                      disabled={finalizing}
                      onClick={() => onFinalChoice(false)}
                      className="ny-secondary w-full min-w-[190px] py-3.5 text-sm sm:w-auto"
                    >
                      다른 인연 만나기
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
              className="space-y-1.5"
            >
              <div className="flex items-end gap-2.5">
                <div className="relative flex-1">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    maxLength={MAX_USER_MESSAGE_LENGTH}
                    value={input}
                    disabled={sending}
                    onChange={(e) =>
                      setInput(e.target.value.slice(0, MAX_USER_MESSAGE_LENGTH))
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    placeholder={
                      session.turn === MAX_TURNS_PER_EPISODE - 1
                        ? `이번 화 마지막 대사예요 (${character.name}에게 진심을 전해 보세요)`
                        : `${character.name}에게 건넬 대사를 자유롭게 입력해 주세요...`
                    }
                    className="w-full resize-none rounded-2xl border border-white/[0.12] bg-white/[0.04] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none disabled:opacity-50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="ny-primary h-[46px] shrink-0 px-5"
                  aria-label="대사 보내기"
                >
                  보내기
                </button>
              </div>
              <div className="flex items-center justify-between px-1 font-mono text-[10px] text-zinc-500">
                <span>FREE INPUT · MAX 150</span>
                <span
                  className={
                    input.length >= MAX_USER_MESSAGE_LENGTH - 15
                      ? "font-semibold text-[#fe8fb5]"
                      : ""
                  }
                >
                  {input.length} / {MAX_USER_MESSAGE_LENGTH}
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </BlurFade>
  );
}
