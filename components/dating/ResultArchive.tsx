"use client";

import { getCharacterById } from "@/lib/dating/characters";
import { downloadResultCardPng } from "@/lib/dating/cardCanvas";
import { getFirstTalkPlainText } from "@/lib/dating/firstTalkTeaser";
import {
  BlurFade,
  MagicCard,
  ShimmerButton,
} from "@/components/ui/magic-ui";
import type {
  CharacterProgress,
  EpisodeNumber,
  ResultCard,
} from "@/lib/dating/types";

interface ResultArchiveProps {
  cards: ResultCard[];
  progressByCharacter: Record<string, CharacterProgress>;
  chosenPartnerId: string | null;
  canEnterFinalChoice: boolean;
  onGoToGallery: () => void;
  onEnterFinalChoice: () => void;
  onResumeHeldEpisode: (characterId: string, nextEpisode: EpisodeNumber) => void;
  onClearArchive: () => void;
}

export default function ResultArchive({
  cards,
  progressByCharacter,
  chosenPartnerId,
  canEnterFinalChoice,
  onGoToGallery,
  onEnterFinalChoice,
  onResumeHeldEpisode,
  onClearArchive,
}: ResultArchiveProps) {
  if (cards.length === 0) {
    return (
      <BlurFade className="mx-auto max-w-2xl">
        <MagicCard className="p-10 text-center">
          <span className="inline-block rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-[0.16em] text-zinc-400">
            ARCHIVE EMPTY
          </span>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-white">
            아직 수집한 속마음 결과 카드가 없어요
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            블라인드 소개팅 에피소드를 완료하고 최종 선택(또는 히든 엔딩)을
            달성하면, 캐릭터의 속마음 인터뷰 카드가 이곳에 보관됩니다.
          </p>
          <ShimmerButton
            type="button"
            onClick={onGoToGallery}
            className="mt-6"
          >
            블라인드 로비로 가기
          </ShimmerButton>
        </MagicCard>
      </BlurFade>
    );
  }

  return (
    <BlurFade className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] tracking-[0.18em] text-zinc-500">
            ENDING ARCHIVE
          </p>
          <h2 className="mt-0.5 text-2xl font-semibold tracking-tight text-white">
            속마음 결과 카드 · 엔딩 도감
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            지금까지 수집한 속마음 인터뷰 카드와 히든 엔딩 기록입니다 (
            {cards.length}장)
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("수집된 엔딩 도감 기록을 모두 비울까요?")) {
              onClearArchive();
            }
          }}
          className="rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs text-zinc-400 transition hover:border-rose-400/35 hover:bg-rose-500/10 hover:text-rose-200"
        >
          도감 비우기
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card, idx) => {
          const character = getCharacterById(card.characterId);
          const progress = progressByCharacter[card.characterId];
          const isRevealed = Boolean(card.isCharacterRevealed || card.matched);
          const isSeasonFinalCard = card.episodeTitle.startsWith("FINAL CHOICE");
          const isChosen = chosenPartnerId === card.characterId;
          const isHeldNow = Boolean(
            !isSeasonFinalCard &&
              progress?.isOnHold &&
              !progress?.isEnded &&
              !progress?.isFinalCouple &&
              card.matched &&
              card.episode < 3 &&
              progress.unlockedEpisode === card.episode + 1,
          );
          const nextHoldEp =
            isHeldNow && isChosen && card.episode < 3
              ? ((card.episode + 1) as EpisodeNumber)
              : null;
          const canJumpToFinal = Boolean(
            isHeldNow && !chosenPartnerId && canEnterFinalChoice,
          );

          return (
            <MagicCard
              key={`${card.characterId}-${card.episode}-${card.createdAt || idx}`}
              className="flex flex-col"
            >
              <article className="flex h-full flex-col">
                <div className="relative h-44 overflow-hidden bg-zinc-950">
                  {character && (
                    <img
                      src={
                        isRevealed
                          ? character.portraitUrl
                          : character.blindPortraitUrl
                      }
                      alt={
                        isRevealed
                          ? character.name
                          : `${character.name} 블라인드`
                      }
                      onError={(e) => {
                        e.currentTarget.src = character.fallbackPortraitUrl;
                      }}
                      className={`h-full w-full object-cover object-top ${
                        isRevealed ? "" : "scale-105 brightness-95"
                      }`}
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/30 to-transparent" />
                  <div className="absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-white/15 bg-black/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-200 backdrop-blur-sm">
                        {isSeasonFinalCard ? "FINAL" : `EP.0${card.episode}`}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          card.endingTier === "SECRET"
                            ? "bg-gradient-to-r from-[#ffaa40] to-[#fe8fb5] text-zinc-950"
                            : card.endingTier === "TRUE" ||
                                card.endingType === "EARLY_MATCH"
                              ? "bg-amber-300 text-zinc-950"
                              : card.endingTier === "SOME"
                                ? "border border-violet-300/40 bg-violet-500/30 text-violet-100 backdrop-blur-sm"
                                : card.matched
                                  ? "bg-white text-zinc-950"
                                  : "border border-white/15 bg-black/70 text-zinc-300"
                        }`}
                      >
                        {isSeasonFinalCard
                          ? card.endingTier === "SECRET"
                            ? `SECRET · ${card.endingTitle || "시크릿"}`
                            : card.endingTier === "TRUE"
                              ? "TRUE · 최종 커플"
                              : card.endingTier === "SOME"
                                ? "SOME · 썸 엔딩"
                                : "FINAL · 최종 커플"
                          : card.endingType === "FORCED_EXIT" ||
                              card.isForcedExit
                            ? "BAD · 조기 종료"
                            : card.endingTier === "SOME"
                              ? "완료 · 썸 유지"
                              : card.isFinalCouple
                                ? card.endingTier === "SECRET"
                                  ? `SECRET · ${card.endingTitle || "시크릿"}`
                                  : card.endingTier === "TRUE"
                                    ? "TRUE · 최종 커플"
                                    : "NORMAL · 최종 커플"
                                : card.endingType === "EARLY_MATCH"
                                  ? "완료 · FIRST MOVE"
                                  : card.matched
                                    ? "대화 완료"
                                    : "완료 · 비공개"}
                      </span>
                    </div>
                    {isHeldNow && (
                      <span className="rounded-full border border-amber-300/45 bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100 backdrop-blur-md">
                        보류 중
                      </span>
                    )}
                  </div>

                  {!isRevealed && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="rounded-full border border-white/15 bg-black/65 px-2.5 py-1 font-mono text-[10px] text-zinc-300 backdrop-blur-sm">
                        BLIND
                      </span>
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3.5 right-3.5">
                    <h3 className="text-lg font-semibold tracking-tight text-white">
                      {card.characterName}
                    </h3>
                    <p className="truncate text-[11px] text-zinc-400">
                      {card.episodeTitle}
                    </p>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                  <div className="space-y-3">
                    <p className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-sm font-medium text-zinc-100">
                      “{card.innerThought}”
                    </p>
                    {card.epilogue?.afterHoursText && (
                      <div className="rounded-xl border border-white/[0.07] bg-black/45 px-3 py-2 text-[11px] leading-relaxed text-zinc-300">
                        <span className="font-mono text-[10px] font-semibold text-[#fe8fb5]">
                          {card.epilogue.afterHoursTime} ·{" "}
                        </span>
                        <span>{getFirstTalkPlainText(card)}</span>
                      </div>
                    )}
                    <div className="space-y-1 text-[11px] text-zinc-400">
                      <p>
                        <span className="text-zinc-500">기억: </span>
                        {card.rememberedPoint}
                      </p>
                      <p>
                        <span className="text-zinc-500">포인트: </span>
                        {card.highlightReason}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                    <span className="font-mono text-xs font-semibold text-zinc-200">
                      {card.finalAffinity} PT
                    </span>
                    <div className="flex items-center gap-1.5">
                      {nextHoldEp && (
                        <button
                          type="button"
                          onClick={() =>
                            onResumeHeldEpisode(card.characterId, nextHoldEp)
                          }
                          className="rounded-lg border border-amber-300/35 bg-amber-400/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 transition hover:bg-amber-400/25"
                        >
                          EP.0{nextHoldEp} 이어가기
                        </button>
                      )}
                      {canJumpToFinal && (
                        <button
                          type="button"
                          onClick={onEnterFinalChoice}
                          className="rounded-lg border border-[#fe8fb5]/40 bg-[#fe8fb5]/15 px-2.5 py-1.5 text-[11px] font-medium text-pink-100 transition hover:bg-[#fe8fb5]/25"
                        >
                          최종 선택
                        </button>
                      )}
                      {character && (
                        <button
                          type="button"
                          onClick={() => downloadResultCardPng(card, character)}
                          className="rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.09]"
                        >
                          9:16 저장
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            </MagicCard>
          );
        })}
      </div>
    </BlurFade>
  );
}
