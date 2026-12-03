"use client";

import { useState } from "react";
import {
  DATING_CHARACTERS,
  getCharacterById,
  getEpisodeScenario,
} from "@/lib/dating/characters";
import {
  getFinalChoiceAppealLine,
  isSelectableForSeasonFinal,
} from "@/lib/dating/engine";
import {
  AnimatedGradientText,
  BlurFade,
  BorderBeam,
  MagicCard,
  ShimmerButton,
  ShineBorder,
} from "@/components/ui/magic-ui";
import type {
  CharacterProgress,
  EpisodeNumber,
  SeasonFinalResult,
} from "@/lib/dating/types";

interface FinalChoiceStageProps {
  progressByCharacter: Record<string, CharacterProgress>;
  seasonFinalResult: SeasonFinalResult | null;
  loadingEpisode: boolean;
  onConfirmFinalChoice: (chosenCharacterId: string | null) => void;
  onContinueWithChosen: (characterId: string, episode: EpisodeNumber) => void;
  onBackToLobby: () => void;
  onGoToArchive: () => void;
  onStartNewSeason: () => void;
}

export default function FinalChoiceStage({
  progressByCharacter,
  seasonFinalResult,
  loadingEpisode,
  onConfirmFinalChoice,
  onContinueWithChosen,
  onBackToLobby,
  onGoToArchive,
  onStartNewSeason,
}: FinalChoiceStageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // ===== AFTER CHOICE VIEW =====
  if (seasonFinalResult) {
    const chosenChar = seasonFinalResult.chosenCharacterId
      ? getCharacterById(seasonFinalResult.chosenCharacterId)
      : null;
    const chosenProg = chosenChar
      ? progressByCharacter[chosenChar.id]
      : undefined;
    const nextEp: EpisodeNumber | null =
      chosenChar &&
      chosenProg &&
      !chosenProg.isEnded &&
      !chosenProg.isFinalCouple
        ? (Math.max(2, chosenProg.unlockedEpisode || 2) as EpisodeNumber)
        : null;
    const nextScenario =
      chosenChar && nextEp ? getEpisodeScenario(chosenChar, nextEp) : null;

    return (
      <BlurFade className="mx-auto max-w-4xl space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-zinc-950/85 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
          <BorderBeam
            size={240}
            duration={12}
            colorFrom="#ffaa40"
            colorTo="#9c40ff"
          />

          <div className="relative z-10 space-y-6">
            {/* Top Header */}
            <div className="space-y-3 text-center">
              <span
                className={`inline-block rounded-full border px-4 py-1 font-mono text-[11px] font-semibold tracking-wider ${
                  chosenChar
                    ? "border-[#fe8fb5]/40 bg-[#fe8fb5]/15 text-pink-200"
                    : "border-white/15 bg-white/[0.06] text-zinc-200"
                }`}
              >
                {chosenChar
                  ? "FINAL CHOICE · 대면 데이트 파트너 선택 완료"
                  : `SOLO ENDING · ${seasonFinalResult.endingTitle}`}
              </span>
              <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {chosenChar ? (
                  <>
                    당신의 선택은,{" "}
                    <AnimatedGradientText>
                      {chosenChar.name}
                    </AnimatedGradientText>
                  </>
                ) : (
                  "이번 시즌, 나만의 계절"
                )}
              </h1>
              <p className="text-sm text-zinc-400">
                {chosenChar
                  ? `이제 ${chosenChar.name}과(와) 블라인드를 넘어 2화·3화 대면 데이트를 이어가세요.`
                  : seasonFinalResult.endingSubtitle}
              </p>
            </div>

            {/* Chosen Partner Spotlight */}
            <div className="grid gap-6 md:grid-cols-12">
              {chosenChar && (
                <div className="md:col-span-5">
                  <div className="relative overflow-hidden rounded-2xl border border-white/[0.12] bg-zinc-950 shadow-2xl">
                    <div className="aspect-[3/4] w-full overflow-hidden">
                      <img
                        src={chosenProg?.isRevealed ? chosenChar.portraitUrl : chosenChar.blindPortraitUrl}
                        alt={chosenChar.name}
                        onError={(e) => {
                          e.currentTarget.src = chosenChar.fallbackPortraitUrl;
                        }}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4">
                      <p className="text-2xl font-semibold tracking-tight text-white">
                        {chosenChar.name}
                      </p>
                      <p className="text-xs text-zinc-300">
                        {chosenChar.age}세 · {chosenChar.job} · {chosenChar.mbti}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div
                className={`flex flex-col justify-between space-y-4 ${
                  chosenChar ? "md:col-span-7" : "md:col-span-12"
                }`}
              >
                <div className="space-y-4">
                  <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-5">
                    <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#fe8fb5]">
                      {chosenChar
                        ? `${chosenChar.name}의 한 마디`
                        : "SEASON FINALE NOTE"}
                    </p>
                    <p className="mt-2 text-lg font-medium leading-relaxed text-white">
                      “{seasonFinalResult.finalSpeech}”
                    </p>
                  </div>

                  {chosenChar && nextEp && nextScenario ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-black/50 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-200">
                          NEXT · EP.0{nextEp} [{nextScenario.stageTag}]
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {nextScenario.timeAndWeather}
                        </span>
                      </div>
                      <h2 className="mt-2 text-xl font-semibold tracking-tight text-white">
                        {nextScenario.title}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                        {nextScenario.missionSummary}
                      </p>
                      {chosenProg?.memorySummary && (
                        <p className="mt-3 rounded-xl border border-[#fe8fb5]/20 bg-[#fe8fb5]/[0.05] px-3 py-2 text-[11px] text-zinc-300">
                          <span className="font-semibold text-[#fe8fb5]">
                            1화에서 이어지는 기억:{" "}
                          </span>
                          {chosenProg.memorySummary}
                        </p>
                      )}
                    </div>
                  ) : !chosenChar ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-black/50 p-5">
                      <p className="font-mono text-[10px] font-semibold tracking-wider text-amber-300">
                        EPILOGUE · 나만의 계절
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                        {seasonFinalResult.epilogue.epilogueStory}
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* Action Buttons */}
                <div className="space-y-2.5 pt-1">
                  {chosenChar && nextEp && nextScenario ? (
                    <ShimmerButton
                      type="button"
                      disabled={loadingEpisode}
                      onClick={() => onContinueWithChosen(chosenChar.id, nextEp)}
                      className="w-full py-4 text-sm"
                    >
                      {loadingEpisode
                        ? `EP.0${nextEp} 기억 연결 중...`
                        : `EP.0${nextEp} [${nextScenario.stageTag}] 「${nextScenario.title}」 대화 이어가기`}
                    </ShimmerButton>
                  ) : (
                    <ShimmerButton
                      type="button"
                      onClick={onStartNewSeason}
                      className="w-full py-3.5 text-sm"
                    >
                      새 시즌 시작하기 (엔딩 도감 유지)
                    </ShimmerButton>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onBackToLobby}
                      className="ny-secondary py-2.5 text-xs"
                    >
                      로비로 돌아가기
                    </button>
                    <button
                      type="button"
                      onClick={onGoToArchive}
                      className="ny-secondary py-2.5 text-xs"
                    >
                      엔딩 도감 보기
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Unchosen Characters' Final Inner Thoughts */}
            {seasonFinalResult.unchosenReactions.length > 0 && (
              <div className="space-y-3 border-t border-white/[0.08] pt-5">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-zinc-400">
                  UNCHOSEN · 선택받지 못한 인연들의 마지막 속마음
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {seasonFinalResult.unchosenReactions.map((reaction) => {
                    const c = getCharacterById(reaction.characterId);
                    return (
                      <div
                        key={reaction.characterId}
                        className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-black/45 p-3.5"
                      >
                        {c && (
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-white/[0.12] bg-zinc-900">
                            <img
                              src={
                                reaction.wasRevealed
                                  ? c.portraitUrl
                                  : c.blindPortraitUrl
                              }
                              alt={c.name}
                              onError={(e) => {
                                e.currentTarget.src = c.fallbackPortraitUrl;
                              }}
                              className={`h-full w-full object-cover object-top ${
                                reaction.wasRevealed
                                  ? "grayscale-[35%]"
                                  : "scale-110 brightness-95"
                              }`}
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-zinc-200">
                            {reaction.characterName}
                          </p>
                          <p className="mt-1 text-xs italic leading-relaxed text-zinc-400">
                            “{reaction.line}”
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </BlurFade>
    );
  }

  // ===== SELECTION STAGE =====
  const selectedChar = selectedId ? getCharacterById(selectedId) : null;

  return (
    <BlurFade className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-zinc-950/85 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        <BorderBeam
          size={220}
          duration={13}
          colorFrom="#ffaa40"
          colorTo="#9c40ff"
        />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-block rounded-full border border-white/[0.14] bg-white/[0.04] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#fe8fb5]">
              FINAL CHOICE · 대면 데이트 상대 선택
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              세 사람 중,{" "}
              <AnimatedGradientText>2화를 함께할 한 사람</AnimatedGradientText>은
              누구인가요?
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              세 명 모두와 1화 블라인드 대화를 마쳤어요. 여기서 선택한{" "}
              <strong className="font-medium text-zinc-100">단 한 사람</strong>과{" "}
              <strong className="font-medium text-amber-200">
                2화·3화 대면 데이트
              </strong>
              를 이어가며 최종 6종 엔딩과 시크릿 엔딩을 향해 나아갑니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToLobby}
            className="ny-secondary px-4 py-2.5 text-xs"
          >
            로비로 돌아가기
          </button>
        </div>
      </section>

      {/* 3 Candidates Spotlight Grid */}
      <div className="grid gap-5 md:grid-cols-3">
        {DATING_CHARACTERS.map((char) => {
          const prog = progressByCharacter[char.id];
          const revealed = Boolean(prog?.isRevealed);
          const selectable = isSelectableForSeasonFinal(prog);
          const isPicked = selectedId === char.id;
          const ep2Scenario = getEpisodeScenario(char, 2);

          return (
            <MagicCard
              key={char.id}
              active={isPicked}
              onClick={() => {
                if (selectable) setSelectedId(char.id);
              }}
              role={selectable ? "button" : undefined}
              tabIndex={selectable ? 0 : -1}
              onKeyDown={(e) => {
                if (selectable && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  setSelectedId(char.id);
                }
              }}
              className={`flex flex-col ${
                !selectable
                  ? "cursor-not-allowed opacity-55"
                  : "cursor-pointer"
              }`}
            >
              {isPicked && (
                <ShineBorder shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]} />
              )}

              {/* Portrait */}
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-zinc-950">
                <img
                  src={revealed ? char.portraitUrl : char.blindPortraitUrl}
                  alt={revealed ? char.name : `${char.name} 블라인드`}
                  onError={(e) => {
                    e.currentTarget.src = char.fallbackPortraitUrl;
                  }}
                  className={`h-full w-full object-cover object-top transition duration-500 ${
                    !revealed
                      ? "scale-105 brightness-95"
                      : !selectable
                        ? "grayscale brightness-75"
                        : "group-hover/magic:scale-[1.03]"
                  }`}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/30 to-black/25" />

                <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold backdrop-blur-md ${
                      !selectable
                        ? "border border-white/15 bg-black/75 text-zinc-400"
                        : prog?.unlockedHiddenEnding
                          ? "bg-amber-300 text-zinc-950"
                          : "bg-white text-zinc-950"
                    }`}
                  >
                    {!selectable
                      ? "선택 불가 · 인연 종료"
                      : prog?.unlockedHiddenEnding
                        ? "EP.01 · FIRST MOVE"
                        : "EP.01 완료 · 선택 가능"}
                  </span>
                  {isPicked && (
                    <span className="rounded-full bg-[#fe8fb5] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-950 shadow">
                      PICKED
                    </span>
                  )}
                </div>

                {!selectable && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/35 text-center">
                    <span className="rounded-full border border-white/15 bg-black/65 px-3 py-1 font-mono text-[10px] tracking-widest text-zinc-300">
                      LOCKED
                    </span>
                    <p className="mt-2 text-xs font-medium text-zinc-300">
                      {prog?.finalizedResultCard?.isForcedExit
                        ? "먼저 자리를 떠났습니다"
                        : "블라인드가 열리지 않았습니다"}
                    </p>
                  </div>
                )}

                <div className="absolute bottom-3 left-4 right-4">
                  <h2 className="text-2xl font-semibold tracking-tight text-white">
                    {char.name}
                    <span className="ml-1.5 text-xs font-normal text-zinc-400">
                      {char.age}세
                    </span>
                  </h2>
                  <p className="text-xs text-zinc-300">
                    {char.job}
                    {revealed ? ` · ${char.mbti}` : ""}
                  </p>
                </div>
              </div>

              {/* Card Body */}
              <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
                <div className="space-y-3">
                  <p className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 text-sm italic leading-relaxed text-zinc-200">
                    “{getFinalChoiceAppealLine(char, prog)}”
                  </p>

                  {prog?.memorySummary && (
                    <div className="text-[11px] leading-relaxed text-zinc-400">
                      <span className="font-semibold text-zinc-200">
                        1화에서 기억한 나:{" "}
                      </span>
                      {prog.memorySummary}
                    </div>
                  )}

                  {selectable && (
                    <div className="rounded-xl border border-white/[0.08] bg-black/45 px-3 py-2 text-[11px] text-zinc-300">
                      <span className="font-mono text-[10px] font-semibold text-amber-300">
                        EP.02{" "}
                      </span>
                      {ep2Scenario.title}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!selectable}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (selectable) setSelectedId(char.id);
                  }}
                  className={
                    !selectable
                      ? "w-full cursor-not-allowed rounded-xl border border-white/[0.08] bg-black/40 py-2.5 text-xs text-zinc-500"
                      : isPicked
                        ? "ny-primary w-full py-2.5 text-xs"
                        : "ny-secondary w-full py-2.5 text-xs"
                  }
                >
                  {!selectable
                    ? "선택 불가"
                    : isPicked
                      ? `${char.name} 선택됨`
                      : `${char.name} 선택하기`}
                </button>
              </div>
            </MagicCard>
          );
        })}
      </div>

      {/* Bottom Final Confirmation Bar */}
      <div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-white/[0.1] bg-zinc-950/90 p-5 backdrop-blur-xl sm:flex-row sm:px-6">
        <div className="text-center sm:text-left">
          <p className="text-sm font-semibold text-white">
            {selectedChar
              ? `${selectedChar.name}과(와) 2화 대면 데이트를 이어갈까요?`
              : "2화를 함께 이어갈 한 사람을 선택해 주세요"}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            선택을 확정하면 나머지 두 사람의 마지막 속마음이 공개되고, 선택한
            상대와의 2화가 열립니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  "세 사람 중 아무도 선택하지 않고 솔로 엔딩으로 이번 시즌을 마무리할까요?",
                )
              ) {
                onConfirmFinalChoice(null);
              }
            }}
            className="ny-secondary px-4 py-3 text-xs text-zinc-300"
          >
            아무도 선택하지 않기
          </button>
          <ShimmerButton
            type="button"
            disabled={!selectedChar}
            onClick={() => {
              if (!selectedChar) return;
              onConfirmFinalChoice(selectedChar.id);
            }}
            className="min-w-[220px] py-3 text-sm"
          >
            {selectedChar
              ? `${selectedChar.name} 선택하고 2화로`
              : "한 명을 선택해 주세요"}
          </ShimmerButton>
        </div>
      </div>
    </BlurFade>
  );
}
