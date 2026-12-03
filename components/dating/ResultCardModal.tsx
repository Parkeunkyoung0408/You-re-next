"use client";

import { track } from "@/lib/analytics";

import { useState } from "react";
import { getEpisodeScenario } from "@/lib/dating/characters";
import { downloadResultCardPng } from "@/lib/dating/cardCanvas";
import {
  FIRST_TALK_TEASER_NOTE,
  getFirstTalkPlainText,
  getFirstTalkTeaser,
} from "@/lib/dating/firstTalkTeaser";
import {
  ShimmerButton,
} from "@/components/ui/magic-ui";
import type {
  DatingCharacter,
  EpisodeNumber,
  ResultCard,
} from "@/lib/dating/types";

interface ResultCardModalProps {
  card: ResultCard;
  onRevealFace?: () => void;
  revealLabel?: string;
  character: DatingCharacter;
  loadingNext: boolean;
  isChosenPartner?: boolean;
  canEnterFinalChoice?: boolean;
  remainingForFinalCount?: number;
  onClose: () => void;
  onEnterNextEpisode: (nextEpisode: EpisodeNumber) => void;
  onHoldAndExplore: () => void;
  onEnterFinalChoice?: () => void;
  onWriteNovel?: () => void;
  onStartNewSeason?: () => void;
  onExploreOthers: () => void;
}

export default function ResultCardModal({
  card,
  onRevealFace,
  revealLabel,
  character,
  loadingNext,
  isChosenPartner = false,
  canEnterFinalChoice = false,
  remainingForFinalCount = 0,
  onClose,
  onEnterNextEpisode,
  onHoldAndExplore,
  onEnterFinalChoice,
  onWriteNovel,
  onStartNewSeason,
  onExploreOthers,
}: ResultCardModalProps) {
  const [copied, setCopied] = useState(false);
  const [savingImg, setSavingImg] = useState(false);

  const isRevealed = Boolean(card.isCharacterRevealed);
  const firstTalk = getFirstTalkTeaser(card);
  const nextEpisode: EpisodeNumber | null =
    card.matched && card.episode < 3
      ? ((card.episode + 1) as EpisodeNumber)
      : null;
  const nextScenario = nextEpisode
    ? getEpisodeScenario(character, nextEpisode)
    : null;

  const handleSavePng = async () => {
    setSavingImg(true);
    try {
      await downloadResultCardPng(card, character);
      track("result_card_share", { method: "png", character_id: card.characterId, episode: card.episode, ending_type: card.endingType ?? "UNKNOWN" });
    } finally {
      setSavingImg(false);
    }
  };

  const handleShareText = async () => {
    const statusText =
      card.endingTitle ||
      (card.endingType === "FORCED_EXIT" || card.isForcedExit
        ? "만남 조기 종료"
        : card.endingType === "EARLY_MATCH"
          ? "FIRST MOVE 히든 엔딩 달성"
          : card.isFinalCouple
            ? "최종 커플 성사"
            : card.matched
              ? (isRevealed ? "블라인드 매칭 성공 · 비주얼 공개" : "블라인드 매칭 성공 · 얼굴 공개 대기")
              : "BLIND FAILED · 블라인드 유지");
    const tierTag = card.endingTier ? `[${card.endingTier}] ` : "";
    const afterHoursLine = card.epilogue?.afterHoursText
      ? `\n그날 밤 첫 톡 (${card.epilogue.afterHoursTime}): "${getFirstTalkPlainText(card)}"`
      : "";
    const summary = `[다음은 너] ${character.name} EP.0${card.episode} (${card.episodeTitle})
엔딩: ${tierTag}${statusText} (호감도 ${card.finalAffinity}점)
속마음: "${card.innerThought}"${afterHoursLine}
기억된 포인트: ${card.rememberedPoint}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `다음은 너 · ${character.name} 속마음 카드`,
          text: summary,
        });
      } else {
        await navigator.clipboard.writeText(summary);
      }
      track("result_card_share", {
        method: "share" in navigator ? "share_sheet" : "clipboard",
        character_id: card.characterId,
        episode: card.episode,
        ending_type: card.endingType ?? "UNKNOWN",
      });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Share sheet cancelled
    }
  };

  const statusBadge =
    card.endingTier === "BAD" ||
    card.endingType === "FORCED_EXIT" ||
    card.isForcedExit
      ? {
          label: `BAD · ${card.endingTitle || "만남 조기 종료"}`,
          cls: "border border-rose-400/40 bg-rose-950/90 text-rose-200",
        }
      : card.isFinalCouple
        ? card.endingTier === "SECRET"
          ? {
              label: `SECRET ENDING · 「${card.endingTitle || "시크릿 엔딩"}」`,
              cls: "bg-gradient-to-r from-[#ffaa40] via-[#fe8fb5] to-[#9c40ff] text-zinc-950",
            }
          : card.endingTier === "TRUE"
            ? {
                label: `TRUE ENDING · ${card.endingTitle || "확신의 연인"}`,
                cls: "bg-amber-300 text-zinc-950",
              }
            : {
                label: `FINAL COUPLE · ${card.endingTitle || "최종 커플 성사"}`,
                cls: "bg-white text-zinc-950",
              }
        : card.endingType === "EARLY_MATCH"
          ? {
              label: `EP.0${card.episode} 완료 · FIRST MOVE`,
              cls: "bg-amber-300 text-zinc-950",
            }
          : card.endingTier === "SOME"
            ? {
                label: `SOME · ${card.endingTitle || "아슬아슬한 썸 유지"}`,
                cls: "border border-violet-300/40 bg-violet-500/30 text-violet-100 backdrop-blur-sm",
              }
            : card.matched
              ? {
                  label:
                    card.episode === 1
                      ? "EP.01 완료 · 얼굴 공개"
                      : `EP.0${card.episode} 완료`,
                  cls: "bg-white text-zinc-950",
                }
              : !isRevealed
                ? {
                    label: "EP.01 완료 · 블라인드 유지",
                    cls: "border border-white/15 bg-black/75 text-zinc-200",
                  }
                : !card.userWantsNextDate
                  ? {
                      label: `FRIEND · ${card.endingTitle || "다른 인연 선택"}`,
                      cls: "border border-white/15 bg-black/70 text-zinc-200",
                    }
                  : {
                      label: `FRIEND · ${card.endingTitle || "아쉽게 엇갈린 시그널"}`,
                      cls: "border border-amber-300/35 bg-black/70 text-amber-100",
                    };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-lg"
      role="dialog"
      aria-modal="true"
      aria-label={`${character.name} 속마음 결과 카드`}
    >
      <div className="relative max-h-[92vh] w-full max-w-[440px] overflow-y-auto rounded-3xl border border-white/[0.14] bg-zinc-950 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top Editorial Strip */}
        <div className="relative z-10 flex items-center justify-between px-5 pb-3 pt-4 font-mono text-[10px] font-semibold tracking-[0.16em] text-zinc-400">
          <span>SECRET INTERVIEW · 9:16</span>
          <div className="flex items-center gap-2.5">
            <span>EP.0{card.episode} / 03</span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/[0.14] bg-white/[0.04] px-2.5 py-1 font-sans text-[11px] font-medium tracking-normal text-zinc-300 transition hover:border-white/30 hover:bg-white/[0.1] hover:text-white"
              aria-label="결과 카드 닫기"
            >
              닫기
            </button>
          </div>
        </div>

        {/* Portrait Header */}
        <div className="relative z-10 mx-4 overflow-hidden rounded-2xl border border-white/[0.1]">
          <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-900">
            <img
              src={
                isRevealed ? character.portraitUrl : character.blindPortraitUrl
              }
              alt={
                isRevealed
                  ? character.name
                  : `${character.name} 블라인드 실루엣`
              }
              onError={(e) => {
                e.currentTarget.src = character.fallbackPortraitUrl;
              }}
              className={`h-full w-full object-cover object-top ${
                isRevealed ? "" : "scale-105 brightness-95"
              }`}
            />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/25 to-transparent" />

          <div className="absolute left-3 right-3 top-3">
            <span
              className={`inline-block max-w-full truncate rounded-full px-3 py-1 font-mono text-[10px] font-bold tracking-wide shadow-lg ${statusBadge.cls}`}
            >
              {statusBadge.label}
            </span>
          </div>

          {!isRevealed && card.matched && onRevealFace && (
            <button type="button" onClick={onRevealFace} className="absolute bottom-20 left-4 right-4 z-20 rounded-xl bg-[#FEE500] px-4 py-3 text-sm font-semibold text-zinc-950">{revealLabel}</button>
          )}

          {!isRevealed && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="rounded-full border border-white/15 bg-black/60 px-3 py-1 font-mono text-[10px] tracking-widest text-zinc-200 backdrop-blur-sm">
                BLIND LOCKED
              </span>
              <p className="mt-2 text-[11px] font-medium text-zinc-300">
                {card.matched ? "매칭 성공 · 얼굴 공개 대기" : "블라인드 유지 · 매칭 성공 시 공개"}
              </p>
            </div>
          )}

          <div className="absolute bottom-3 left-3.5 right-3.5">
            <h3 className="text-2xl font-semibold tracking-tight text-white">
              {character.name}
            </h3>
            <p className="text-xs text-zinc-400">{card.episodeTitle}</p>
          </div>
        </div>

        {/* Secret Diary Body */}
        <div className="relative z-10 space-y-4 p-5">
          {/* Inner Thought */}
          <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4 text-center">
            <p className="text-[11px] font-semibold tracking-wide text-[#fe8fb5]">
              {character.name}의 속마음
            </p>
            <p className="mt-2 text-lg font-semibold leading-snug text-white">
              “{card.innerThought}”
            </p>
            {card.endingSubtitle && (
              <p className="mt-1.5 text-[11px] text-zinc-400">
                {card.endingSubtitle}
              </p>
            )}
          </div>

          {/* After-Hours First Message + Personalized Epilogue */}
          {card.epilogue && (
            <div
              className={`space-y-3 rounded-2xl border p-4 ${
                card.endingTier === "SECRET"
                  ? "border-amber-300/35 bg-gradient-to-br from-amber-400/10 via-[#fe8fb5]/5 to-transparent"
                  : card.endingTier === "SOME"
                    ? "border-violet-400/30 bg-violet-500/[0.06]"
                    : "border-white/[0.09] bg-white/[0.025]"
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-300">
                  AFTER-HOURS MESSAGE · 그날 밤 첫 톡
                </p>
                <span className="font-mono text-[10px] text-zinc-500">
                  {card.epilogue.afterHoursTime}
                </span>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-white/[0.14] bg-zinc-900">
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
                <div className="flex-1 space-y-2">
                  <div className="rounded-2xl rounded-tl-sm border border-white/[0.09] bg-zinc-900 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-100">
                    {firstTalk?.locked ? (
                      <>
                        {firstTalk.visible}{" "}
                        <span
                          aria-hidden="true"
                          className="select-none blur-[5px]"
                        >
                          {firstTalk.hidden}
                        </span>
                        <span className="sr-only">
                          (뒷이야기는 {FIRST_TALK_TEASER_NOTE})
                        </span>
                      </>
                    ) : (
                      card.epilogue.afterHoursText
                    )}
                  </div>
                  {firstTalk?.locked && (
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-pink-200">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#fe8fb5]" />
                      뒷이야기는 {FIRST_TALK_TEASER_NOTE}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-black/50 px-3.5 py-2.5">
                <p className="font-mono text-[10px] font-semibold tracking-wider text-amber-300">
                  {card.episode === 3
                    ? "EPILOGUE · 그 후의 이야기"
                    : "AFTERNOTE"}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
                  {card.epilogue.epilogueStory}
                </p>
              </div>
            </div>
          )}

          {/* Remembered Point & Highlight Reason */}
          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-xs">
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400">
                REMEMBERED · 기억된 포인트
              </p>
              <p className="leading-relaxed text-zinc-200">
                {card.rememberedPoint}
              </p>
            </div>
            <div className="h-px bg-white/[0.08]" />
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400">
                HIGHLIGHT · 호감 변화 핵심 이유
              </p>
              <p className="leading-relaxed text-zinc-200">
                {card.highlightReason}
              </p>
            </div>
          </div>

          {/* Final Affinity Score Reveal */}
          <div className="rounded-2xl border border-white/[0.08] bg-black/50 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-zinc-400">
                최종 호감도
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tabular-nums text-white">
                  {card.finalAffinity}
                </span>
                <span className="font-mono text-xs text-zinc-500">
                  / 100 (CUT {card.passScore})
                </span>
              </div>
            </div>
            <div className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  card.endingType === "EARLY_MATCH"
                    ? "bg-gradient-to-r from-[#ffaa40] to-[#fe8fb5]"
                    : card.matched
                      ? "bg-gradient-to-r from-[#fe8fb5] to-[#9c40ff]"
                      : "bg-zinc-500"
                }`}
                style={{
                  width: `${Math.min(100, Math.max(4, card.finalAffinity))}%`,
                }}
              />
              <div
                className="absolute bottom-0 top-0 w-0.5 bg-white shadow"
                style={{ left: `${card.passScore}%` }}
                title={`매칭 커트라인 ${card.passScore}점`}
              />
            </div>
            {card.characterAccepted && !card.userWantsNextDate && (
              <p className="mt-2 text-[11px] text-zinc-400">
                {character.name}은(는) 사실 다음 만남을 원했지만, 당신의 선택을
                존중하며 여기서 마무리했어요.
              </p>
            )}
          </div>

          {/* Primary Action CTA */}
          <div className="space-y-2.5 pt-1">
            {nextEpisode && nextScenario ? (
              card.episode === 1 && !isChosenPartner ? (
                <div className="space-y-2">
                  {canEnterFinalChoice && onEnterFinalChoice ? (
                    <ShimmerButton
                      type="button"
                      onClick={onEnterFinalChoice}
                      className="w-full py-3.5 text-sm"
                    >
                      FINAL CHOICE · 세 명 중 2화 상대 선택하기
                    </ShimmerButton>
                  ) : (
                    <ShimmerButton
                      type="button"
                      onClick={onHoldAndExplore}
                      className="w-full py-3.5 text-sm"
                    >
                      보류하고 다른 인연 1화 만나기 (남은{" "}
                      {remainingForFinalCount}명)
                    </ShimmerButton>
                  )}
                  <p className="text-center text-[11px] text-zinc-500">
                    세 명 모두 1화를 마치면 최종 1명을 선택해 2화 대면 데이트를
                    이어갑니다.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <ShimmerButton
                    type="button"
                    disabled={loadingNext}
                    onClick={() => onEnterNextEpisode(nextEpisode)}
                    className="w-full py-3.5 text-sm"
                  >
                    {loadingNext
                      ? `EP.0${nextEpisode} 기억 연결 중...`
                      : `EP.0${nextEpisode} [${nextScenario.stageTag}] 「${nextScenario.title}」 바로 만나기`}
                  </ShimmerButton>
                </div>
              )
            ) : card.isFinalCouple ? (
              <div className="space-y-2.5">
                <div
                  className={`rounded-2xl border p-3.5 text-center ${
                    card.endingTier === "SECRET"
                      ? "border-amber-300/35 bg-gradient-to-r from-amber-400/10 via-[#fe8fb5]/10 to-[#9c40ff]/10"
                      : "border-white/[0.12] bg-white/[0.04]"
                  }`}
                >
                  <p className="text-xs font-semibold text-white">
                    {card.endingTier === "SECRET"
                      ? `${character.name} 시크릿 엔딩 「${card.endingTitle}」 해금`
                      : `${character.name}과 최종 커플이 성사되었어요`}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-400">
                    1화 블라인드 선택부터 3화 고백까지의 모든 기록이 엔딩 도감에
                    저장되었습니다.
                  </p>
                  {card.endingTier !== "SECRET" && character.secretEnding && (
                    <p className="mt-2 inline-block rounded-full border border-amber-300/25 bg-black/50 px-3 py-1 text-[10px] text-amber-200/90">
                      시크릿 엔딩 힌트: {character.secretEnding.unlockHint}
                    </p>
                  )}
                </div>
                {onWriteNovel && (
                  <ShimmerButton
                    type="button"
                    onClick={onWriteNovel}
                    shimmerColor="#ffaa40"
                    className="w-full py-3.5 text-sm"
                  >
                    우리 둘만의 로맨스 소설 엮기 (본편 + 남주 외전)
                  </ShimmerButton>
                )}
                {onStartNewSeason && (
                  <button
                    type="button"
                    onClick={onStartNewSeason}
                    className="ny-secondary w-full py-3 text-xs"
                  >
                    새 시즌 시작하기 (엔딩 도감 · 소설 유지)
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-2xl border border-white/[0.08] bg-black/50 px-4 py-3 text-center text-xs text-zinc-300">
                  <p className="font-medium text-white">
                    {card.endingTier === "SOME"
                      ? `${character.name}과의 이번 시즌은 아슬아슬한 썸으로 남았어요`
                      : `${character.name}과의 이번 시즌 인연은 여기서 마무리되었어요`}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-400">
                    {isChosenPartner
                      ? "이번 시즌의 이야기가 마무리되었습니다. 새 시즌에서 다른 인연이나 다른 선택을 시도해 보세요."
                      : canEnterFinalChoice
                        ? "세 명 모두 1화를 마쳤어요. 최종 선택 무대에서 2화를 함께할 상대와 만나보세요."
                        : "되돌릴 수 없는 소개팅의 여운을 남기고, 로비에서 남은 인연을 만나보세요."}
                  </p>
                </div>
                {card.episode === 3 &&
                  card.endingTier === "SOME" &&
                  onWriteNovel && (
                    <button
                      type="button"
                      onClick={onWriteNovel}
                      className="w-full rounded-xl border border-violet-400/35 bg-violet-500/15 px-5 py-3 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/25"
                    >
                      아슬아슬한 썸, 우리만의 단편 소설로 남기기
                    </button>
                  )}
                {isChosenPartner && onStartNewSeason ? (
                  <ShimmerButton
                    type="button"
                    onClick={onStartNewSeason}
                    className="w-full py-3.5 text-sm"
                  >
                    새 시즌 시작하기 (엔딩 도감 유지)
                  </ShimmerButton>
                ) : canEnterFinalChoice && onEnterFinalChoice ? (
                  <ShimmerButton
                    type="button"
                    onClick={onEnterFinalChoice}
                    className="w-full py-3.5 text-sm"
                  >
                    FINAL CHOICE · 2화 상대 선택하기
                  </ShimmerButton>
                ) : (
                  <ShimmerButton
                    type="button"
                    onClick={onExploreOthers}
                    className="w-full py-3.5 text-sm"
                  >
                    다른 인연 1화 만나보기
                  </ShimmerButton>
                )}
              </div>
            )}

            {/* 9:16 PNG Save & Share */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={savingImg}
                onClick={handleSavePng}
                className="ny-secondary py-2.5 text-xs"
              >
                {savingImg ? "9:16 생성 중..." : "9:16 카드 저장"}
              </button>
              <button
                type="button"
                onClick={handleShareText}
                className="ny-secondary py-2.5 text-xs"
              >
                {copied ? "복사 완료" : "속마음 공유"}
              </button>
            </div>

            {(nextEpisode || card.isFinalCouple) && (
              <button
                type="button"
                onClick={onExploreOthers}
                className="w-full rounded-xl py-2 text-center text-xs text-zinc-500 transition hover:text-zinc-200"
              >
                로비로 돌아가기
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
