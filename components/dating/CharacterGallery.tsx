"use client";

import { useCharacterVoice } from "@/components/dating/useCharacterVoice";
import { DATING_CHARACTERS } from "@/lib/dating/characters";
import { hasFinishedEpisode1 } from "@/lib/dating/engine";
import {
  AnimatedGradientText,
  AnimatedShinyText,
  BlurFade,
  BorderBeam,
  GridPattern,
  MagicCard,
  ShimmerButton,
  ShineBorder,
} from "@/components/ui/magic-ui";
import type {
  CharacterProgress,
  DatingCharacter,
  EpisodeNumber,
  SeasonFinalResult,
} from "@/lib/dating/types";

interface CharacterGalleryProps {
  signedIn: boolean;
  selectedCharacterId: string;
  chosenPartnerId: string | null;
  progressByCharacter: Record<string, CharacterProgress>;
  demoMode: boolean;
  loadingEpisode: boolean;
  canEnterFinalChoice: boolean;
  ep1CompletedCount: number;
  seasonFinalResult: SeasonFinalResult | null;
  onSelectCharacter: (characterId: string) => void;
  onStartEpisode: (characterId: string, episode: EpisodeNumber) => void;
  onResumeActive: (characterId: string) => void;
  onOpenLastCard: (characterId: string) => void;
  onEnterFinalChoice: () => void;
  onStartNewSeason: () => void;
}

function isProgressEnded(prog?: CharacterProgress): boolean {
  if (!prog) return false;
  return Boolean(
    prog.isEnded ||
      prog.isFinalCouple ||
      (prog.finalizedResultCard && !prog.finalizedResultCard.matched),
  );
}

export default function CharacterGallery({
  signedIn,
  selectedCharacterId,
  chosenPartnerId,
  progressByCharacter,
  demoMode,
  loadingEpisode,
  canEnterFinalChoice,
  ep1CompletedCount,
  seasonFinalResult,
  onSelectCharacter,
  onStartEpisode,
  onResumeActive,
  onOpenLastCard,
  onEnterFinalChoice,
  onStartNewSeason,
}: CharacterGalleryProps) {
  const voice = useCharacterVoice(signedIn);
  const activeChar: DatingCharacter =
    DATING_CHARACTERS.find((c) => c.id === selectedCharacterId) ||
    DATING_CHARACTERS[0];
  const activeProgress = progressByCharacter[activeChar.id];
  const isActiveRevealed = Boolean(activeProgress?.isRevealed);
  const isSoloFinished = seasonFinalResult?.endingTier === "SOLO";
  const isChosenActive = chosenPartnerId === activeChar.id;
  const isActiveEnded = isSoloFinished || isProgressEnded(activeProgress);
  const isActiveOnHold = Boolean(activeProgress?.isOnHold && !isActiveEnded);
  const waitingForFinalChoice = Boolean(
    !chosenPartnerId &&
      !isSoloFinished &&
      hasFinishedEpisode1(activeProgress) &&
      !isActiveEnded,
  );
  const hasOngoingSession =
    Boolean(activeProgress?.activeSession) &&
    !activeProgress?.finalizedResultCard &&
    !isActiveEnded;

  const chosenChar = chosenPartnerId
    ? DATING_CHARACTERS.find((c) => c.id === chosenPartnerId) || null
    : null;
  const chosenProgress = chosenChar
    ? progressByCharacter[chosenChar.id]
    : undefined;
  const isSeasonCompletelyOver = Boolean(
    isSoloFinished ||
      (chosenChar && isProgressEnded(chosenProgress)) ||
      DATING_CHARACTERS.every((c) =>
        isProgressEnded(progressByCharacter[c.id]),
      ),
  );

  const revealedCount = DATING_CHARACTERS.filter(
    (c) => progressByCharacter[c.id]?.isRevealed,
  ).length;
  const hiddenCount = DATING_CHARACTERS.filter(
    (c) => progressByCharacter[c.id]?.unlockedHiddenEnding,
  ).length;
  const ongoingCharacters = signedIn && !isSoloFinished
    ? DATING_CHARACTERS.filter((character) => {
        const progress = progressByCharacter[character.id];
        return Boolean(progress?.activeSession && !progress.finalizedResultCard && !isProgressEnded(progress));
      })
    : [];

  return (
    <div className="space-y-9">
      {ongoingCharacters.length > 0 && (
        <section aria-labelledby="ongoing-conversations" className="rounded-2xl border border-[#fe8fb5]/25 bg-[#fe8fb5]/[0.06] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="ongoing-conversations" className="text-base font-semibold text-white">대화 중인 상대</h2>
            <p className="text-xs text-zinc-400">이 기기에 저장된 대화를 이어가세요</p>
          </div>
          <div className="space-y-3">
            {ongoingCharacters.map((character) => {
              const progress = progressByCharacter[character.id];
              const session = progress.activeSession!;
              const lastMessage = session.history.at(-1)?.text;
              return (
                <div key={character.id} className="flex items-center gap-3 rounded-xl bg-black/20 p-3 sm:gap-4">
                  <img src={progress.isRevealed ? character.portraitUrl : character.blindPortraitUrl} alt={progress.isRevealed ? character.name : `${character.name} 블라인드 실루엣`} className="h-14 w-14 shrink-0 rounded-xl object-cover object-top" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-white">
                      {character.name}<span className="text-xs font-normal text-pink-200">{session.episode}화 · {session.turn >= 6 ? "최종 선택 대기" : "대화 중"}</span>
                    </p>
                    {lastMessage && <p className="mt-1 line-clamp-1 text-xs text-zinc-400">{lastMessage}</p>}
                  </div>
                  <button type="button" disabled={loadingEpisode} onClick={() => { voice.stop(); onResumeActive(character.id); }} aria-label={`${character.name} ${session.episode}화 대화 이어가기`} className="shrink-0 rounded-xl bg-[#fe8fb5] px-3 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-pink-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-300 disabled:opacity-50">이어가기</button>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {/* Magic UI Hero Banner */}
      <BlurFade>
        <section className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-zinc-950/80 p-7 shadow-2xl backdrop-blur-xl sm:p-10">
          <BorderBeam
            size={240}
            duration={12}
            colorFrom="#ffaa40"
            colorTo="#9c40ff"
          />
          <GridPattern
            width={40}
            height={40}
            className="stroke-white/[0.035] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_30%,#000_40%,transparent_100%)]"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 12% 8%, rgba(254, 143, 181, 0.14), transparent 48%), radial-gradient(circle at 88% 85%, rgba(156, 64, 255, 0.14), transparent 52%)",
            }}
          />

          <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.03] px-3.5 py-1.5 backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#fe8fb5]" />
                <AnimatedShinyText className="font-mono text-[11px] font-medium tracking-[0.14em]">
                  BLIND-TO-REVEAL · 블라인드 인터랙티브 소개팅
                </AnimatedShinyText>
              </div>

              <h1 className="text-3xl font-semibold leading-[1.2] tracking-tight text-white sm:text-5xl">
                얼굴을 가린 채 오직 대화로 설렘을 확인하고,
                <br />
                <AnimatedGradientText className="font-semibold">
                  매칭에 성공해야 얼굴이 열린다
                </AnimatedGradientText>
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
                실루엣과 3가지 감각 힌트만으로 시작하는 1화 블라인드 소개팅.
                6턴의 대화 끝{" "}
                <strong className="font-medium text-zinc-100">
                  「다음에도 너」
                </strong>
                로 마음이 통하면, 로그인 후 첫 매칭 상대 한 명의 얼굴을 무료로 볼 수 있어요.
                다른 상대의 얼굴과 2·3화 대면 데이트는 시즌 패스로 열려요.
              </p>
            </div>

            {/* Unlock Collection Counter */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[132px] rounded-2xl border border-white/[0.09] bg-black/50 px-4 py-3 backdrop-blur-md">
                <p className="font-mono text-[10px] tracking-widest text-zinc-500">
                  VISUAL UNLOCK
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-white">
                  {revealedCount}
                  <span className="ml-1 text-xs font-normal text-zinc-500">
                    / {DATING_CHARACTERS.length}명 공개
                  </span>
                </p>
              </div>
              <div className="min-w-[132px] rounded-2xl border border-white/[0.09] bg-black/50 px-4 py-3 backdrop-blur-md">
                <p className="font-mono text-[10px] tracking-widest text-zinc-500">
                  HIDDEN ENDING
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-amber-200">
                  {hiddenCount}
                  <span className="ml-1.5 font-mono text-[10px] font-normal text-zinc-500">
                    FIRST MOVE
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>
      </BlurFade>

      {/* Season Stage Banner */}
      <BlurFade delay={60}>
        {isSeasonCompletelyOver ? (
          <MagicCard className="p-5 sm:p-6">
            <ShineBorder shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]} />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-amber-300">
                  SEASON COMPLETE · 이번 시즌 마무리
                </p>
                <h2 className="text-lg font-semibold tracking-tight text-white">
                  {chosenChar && chosenProgress?.isFinalCouple
                    ? `${chosenChar.name}과(와) 이번 시즌 최종 커플이 성사되었어요`
                    : isSoloFinished
                      ? "나만의 계절 · 솔로 엔딩으로 이번 시즌을 마쳤어요"
                      : "이번 시즌의 모든 인연이 마무리되었어요"}
                </h2>
                <p className="text-xs text-zinc-400">
                  수집한 엔딩 도감 기록은 그대로 남긴 채, 새 시즌에서 다른
                  인연의 2·3화를 만나볼 수 있습니다.
                </p>
              </div>
              <ShimmerButton
                type="button"
                onClick={onStartNewSeason}
                className="shrink-0 text-xs"
              >
                새 시즌 시작하기
              </ShimmerButton>
            </div>
          </MagicCard>
        ) : chosenChar && chosenProgress ? (
          <section className="rounded-2xl border border-white/[0.09] bg-zinc-950/80 px-5 pb-5 pt-3 sm:px-6 sm:pb-6 sm:pt-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#fe8fb5]">
                  MY CHOICE · {chosenChar.name} 대면 데이트 진행 중
                </p>
                <h2 className="text-lg font-semibold tracking-tight text-white">
                  최종 선택한 {chosenChar.name}과 EP.0
                  {chosenProgress.unlockedEpisode} 대화를 이어가세요
                </h2>
                <p className="text-xs text-zinc-400">
                  2화·3화 대화를 모두 마치면 호감도와 기억에 따라 6종 최종
                  엔딩과 시크릿 엔딩이 열립니다.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingEpisode}
                onClick={() =>
                  chosenProgress.activeSession &&
                  !chosenProgress.finalizedResultCard
                    ? onResumeActive(chosenChar.id)
                    : onStartEpisode(
                        chosenChar.id,
                        chosenProgress.unlockedEpisode,
                      )
                }
                className="shrink-0 rounded-xl border border-white/15 bg-white/[0.03] px-5 py-3 text-xs font-medium text-white hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-300 disabled:opacity-50"
              >
                {chosenChar.name} EP.0{chosenProgress.unlockedEpisode} 이어가기
              </button>
            </div>
          </section>
        ) : canEnterFinalChoice ? (
          <MagicCard className="p-5 sm:p-6">
            <ShineBorder shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]} />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#fe8fb5]">
                  FINAL CHOICE UNLOCKED · 세 명 모두 1화 완료
                </p>
                <h2 className="text-lg font-semibold tracking-tight text-white">
                  이제 세 명 중 2화 대면 데이트를 이어갈 단 한 명을 선택하세요
                </h2>
                <p className="text-xs text-zinc-400">
                  최종 선택을 확정하면 선택한 상대와 2·3화 대면 데이트가
                  열리고, 나머지 두 사람의 마지막 속마음이 공개됩니다.
                </p>
              </div>
              <ShimmerButton
                type="button"
                onClick={onEnterFinalChoice}
                className="shrink-0 text-xs"
              >
                FINAL CHOICE · 2화 상대 선택하기
              </ShimmerButton>
            </div>
          </MagicCard>
        ) : (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-zinc-950/70 px-5 py-3.5 text-xs backdrop-blur-md">
            <div className="flex items-center gap-2.5 text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
              <span>
                세 명 모두{" "}
                <strong className="font-medium text-zinc-100">
                  1화 블라인드 대화
                </strong>
                를 마치면{" "}
                <strong className="font-medium text-amber-200">
                  FINAL CHOICE
                </strong>
                에서 2화 상대를 선택할 수 있어요
              </span>
            </div>
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[11px] font-medium text-zinc-200">
              EP.01 {ep1CompletedCount} / {DATING_CHARACTERS.length}
            </span>
          </section>
        )}
      </BlurFade>

      {/* Blind Lobby Roster */}
      <BlurFade delay={120}>
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] tracking-[0.18em] text-zinc-500">
                BLIND ROSTER
              </p>
              <h2 className="mt-0.5 text-base font-semibold tracking-tight text-white">
                블라인드 로비 · 오늘의 인연
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                매칭 후 애프터 노트에서 「보류하기」를 누르면 다른 사람을 먼저
                알아본 뒤 다시 돌아올 수 있어요
              </p>
            </div>
            {demoMode && (
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[11px] text-amber-200">
                DEMO MODE
              </span>
            )}
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={voice.toggle} aria-pressed={voice.enabled && !voice.needsClick} className="rounded-full border border-white/20 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-pink-300">
              {voice.needsClick ? "눌러서 목소리 켜기" : voice.enabled ? "목소리 끄기" : "목소리 켜기"}
            </button>
            <span role="status" className="text-xs text-zinc-400">{voice.error || (voice.playingId ? "목소리 재생 중" : "카드에 마우스를 올리거나 눌러 목소리를 들어보세요")}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {DATING_CHARACTERS.map((char) => {
              const prog = progressByCharacter[char.id];
              const revealed = Boolean(prog?.isRevealed);
              const ended = isProgressEnded(prog);
              const isSelected = char.id === activeChar.id;

              return (
                <MagicCard
                  key={char.id}
                  active={isSelected}
                  gradientFrom={revealed ? "#fe8fb5" : "#9c40ff"}
                  gradientTo="#ffaa40"
                  className="cursor-pointer"
                >
                  {isSelected && (
                    <BorderBeam
                      size={160}
                      duration={9}
                      colorFrom="#fe8fb5"
                      colorTo="#9c40ff"
                    />
                  )}
                  <button
                    type="button"
                    onPointerEnter={(event) => voice.hover(char.id, event.pointerType)}
                    onPointerLeave={() => voice.stop(char.id)}
                    onBlur={() => voice.stop(char.id)}
                    onClick={() => { onSelectCharacter(char.id); voice.play(char.id); }}
                    className="group block h-full w-full text-left"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-zinc-950">
                      <img
                        src={revealed ? char.portraitUrl : char.blindPortraitUrl}
                        alt={
                          revealed
                            ? `${char.name} 공개된 프로필`
                            : `${char.name} 블라인드 실루엣`
                        }
                        onError={(e) => {
                          e.currentTarget.src = char.fallbackPortraitUrl;
                        }}
                        className={`h-full w-full object-cover object-top transition duration-700 ${
                          revealed
                            ? "group-hover:scale-[1.03]"
                            : "scale-105 brightness-95"
                        }`}
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/40 to-black/25" />

                      {/* Top Badges */}
                      <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-1.5">
                        {revealed ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/95 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-950 shadow">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            REVEALED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-zinc-200 backdrop-blur-md">
                            <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                            BLIND
                          </span>
                        )}

                        <div className="flex items-center gap-1">
                          {ongoingCharacters.some((character) => character.id === char.id) && (
                            <span className="rounded-full border border-emerald-300/30 bg-emerald-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100">대화 중</span>
                          )}
                          {chosenPartnerId === char.id &&
                            !prog?.isFinalCouple &&
                            !ended && (
                              <span className="rounded-full bg-[#fe8fb5] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-950 shadow">
                                나의 선택
                              </span>
                            )}
                          {prog?.isOnHold &&
                            !ended &&
                            !prog?.isFinalCouple &&
                            chosenPartnerId !== char.id && (
                              <span className="rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[10px] font-medium text-amber-100 backdrop-blur-md">
                                보류 중
                              </span>
                            )}
                          {!prog?.isOnHold &&
                            !ended &&
                            !prog?.isFinalCouple &&
                            chosenPartnerId !== char.id &&
                            hasFinishedEpisode1(prog) && (
                              <span className="rounded-full border border-emerald-400/35 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200 backdrop-blur-md">
                                대화 완료
                              </span>
                            )}
                          {ended && !prog?.isFinalCouple && (
                            <span className="rounded-full border border-white/15 bg-black/70 px-2 py-0.5 text-[10px] font-medium text-zinc-400 backdrop-blur-md">
                              인연 종료
                            </span>
                          )}
                          {prog?.isFinalCouple && (
                            <span className="rounded-full bg-gradient-to-r from-[#ffaa40] to-[#fe8fb5] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-950">
                              최종 커플
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Center Mystery Overlay for Unrevealed Characters */}
                      {!revealed && (
                        <div className="pointer-events-none absolute inset-x-4 top-[32%] flex flex-col items-center text-center">
                          <div className="rounded-full border border-white/15 bg-black/55 px-3 py-1 font-mono text-[10px] tracking-[0.16em] text-zinc-300 backdrop-blur-md">
                            FACE LOCKED
                          </div>
                          <p className="mt-2.5 text-xs font-medium text-zinc-200">
                            {char.silhouetteLabel}
                          </p>
                          <p className="mt-0.5 text-[10px] text-zinc-400">
                            1화 매칭 성공 시 블러 해제
                          </p>
                        </div>
                      )}

                      {/* Bottom Info */}
                      <div className="absolute bottom-3.5 left-3.5 right-3.5 space-y-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-xl font-semibold tracking-tight text-white">
                            {char.name}
                            <span className="ml-1.5 text-xs font-normal text-zinc-400">
                              {char.age}세
                            </span>
                          </h3>
                          <span className="font-mono text-[11px] font-medium text-zinc-300">
                            EP.0{prog?.unlockedEpisode || 1}
                          </span>
                        </div>

                        {revealed ? (
                          <>
                            <p className="text-xs text-zinc-400">{char.job}</p>
                            <div className="flex flex-wrap gap-1">
                              {char.keywords.map((kw) => (
                                <span
                                  key={kw}
                                  className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-200 backdrop-blur-sm"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                          </>
                        ) : (
                          <ul className="space-y-1 text-[11px] text-zinc-300">
                            {char.sensoryHints.map((hint, idx) => (
                              <li key={hint} className="truncate">
                                <span className="mr-1.5 font-mono text-[10px] text-zinc-500">
                                  0{idx + 1}
                                </span>
                                {hint}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </button>
                </MagicCard>
              );
            })}
          </div>
        </section>
      </BlurFade>

      {/* Selected Character Detail & 1~3 Episode Timeline */}
      <BlurFade delay={180}>
        <section className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-zinc-950/85 shadow-2xl backdrop-blur-xl">
          <ShineBorder
            borderWidth={1}
            duration={16}
            shineColor={["#9c40ff", "#fe8fb5", "#ffaa40"]}
          />
          <div className="relative z-10 grid gap-6 p-6 sm:p-8 lg:grid-cols-12">
            {/* Left: Blind Sensory Card OR Unlocked Profile Card */}
            <div className="space-y-5 lg:col-span-5">
              <div className="flex items-start gap-4">
                <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/[0.12] bg-zinc-900">
                  <img
                    src={
                      isActiveRevealed
                        ? activeChar.portraitUrl
                        : activeChar.blindPortraitUrl
                    }
                    alt={activeChar.name}
                    onError={(e) => {
                      e.currentTarget.src = activeChar.fallbackPortraitUrl;
                    }}
                    className={`h-full w-full object-cover object-top ${
                      isActiveRevealed ? "" : "scale-105 brightness-90"
                    }`}
                  />
                  {!isActiveRevealed && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                      <span className="font-mono text-[9px] font-semibold tracking-widest text-zinc-200">
                        BLIND
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-semibold tracking-tight text-white">
                      {activeChar.name}
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                        isActiveRevealed
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                          : "border-white/[0.12] bg-white/[0.04] text-zinc-400"
                      }`}
                    >
                      {isActiveRevealed ? "REVEALED" : "BLIND"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-zinc-300">
                    {activeChar.age}세 · {activeChar.job}
                    {isActiveRevealed ? ` · ${activeChar.mbti}` : ""}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {activeChar.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-300"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3 Sensory Hints Box */}
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-black/45 p-4">
                <p className="font-mono text-[10px] font-medium tracking-[0.14em] text-zinc-400">
                  {isActiveRevealed
                    ? "SENSORY PROFILE · 감각 포인트"
                    : "BLIND SENSORY HINTS · 얼굴 비공개"}
                </p>
                <div className="space-y-2.5 text-xs text-zinc-200">
                  {activeChar.sensoryHints.map((hint, idx) => (
                    <div key={hint} className="flex items-start gap-2.5">
                      <span className="mt-0.5 rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                        0{idx + 1}
                      </span>
                      <span className="leading-relaxed">{hint}</span>
                    </div>
                  ))}
                </div>
                {!isActiveRevealed && (
                  <p className="border-t border-white/[0.08] pt-2.5 text-[11px] text-zinc-500">
                    실루엣: {activeChar.silhouetteLabel}
                  </p>
                )}
              </div>

              <blockquote className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.04] to-transparent p-4 text-sm italic leading-relaxed text-zinc-200">
                “{activeChar.introQuote}”
              </blockquote>

              {activeProgress?.memorySummary && (
                <div className="rounded-2xl border border-[#fe8fb5]/20 bg-[#fe8fb5]/[0.05] p-4">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-[#fe8fb5]">
                    MEMORY · {activeChar.name}이(가) 기억하고 있는 나
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    {activeProgress.memorySummary}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {isActiveEnded ? (
                  <button
                    type="button"
                    onClick={() => onOpenLastCard(activeChar.id)}
                    className="ny-secondary flex-1 py-3 text-xs"
                  >
                    {activeProgress?.isFinalCouple
                      ? "최종 커플 애프터 노트 보기"
                      : "마지막 애프터 노트 보기 (이번 시즌 종료)"}
                  </button>
                ) : hasOngoingSession ? (
                  <ShimmerButton
                    type="button"
                    disabled={loadingEpisode}
                    onClick={() => onResumeActive(activeChar.id)}
                    className="flex-1"
                  >
                    진행 중인 EP.0{activeProgress.activeSession?.episode} 이어가기
                  </ShimmerButton>
                ) : waitingForFinalChoice ? (
                  canEnterFinalChoice ? (
                    <ShimmerButton
                      type="button"
                      onClick={onEnterFinalChoice}
                      className="flex-1"
                    >
                      FINAL CHOICE · 2화 상대 선택하기
                    </ShimmerButton>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenLastCard(activeChar.id)}
                      className="ny-secondary flex-1 py-3 text-xs"
                    >
                      1화 대화 완료 · 보류 중 (애프터 노트 보기)
                    </button>
                  )
                ) : isChosenActive ? (
                  <ShimmerButton
                    type="button"
                    disabled={loadingEpisode}
                    onClick={() =>
                      onStartEpisode(
                        activeChar.id,
                        activeProgress?.unlockedEpisode || 2,
                      )
                    }
                    className="flex-1"
                  >
                    {loadingEpisode
                      ? "에피소드 준비 중..."
                      : `EP.0${activeProgress.unlockedEpisode} 대면 데이트 입장`}
                  </ShimmerButton>
                ) : (
                  <ShimmerButton
                    type="button"
                    disabled={loadingEpisode}
                    onClick={() => onStartEpisode(activeChar.id, 1)}
                    className="flex-1"
                  >
                    {loadingEpisode
                      ? "에피소드 준비 중..."
                      : `${activeChar.name}과 1화 블라인드 소개팅`}
                  </ShimmerButton>
                )}
              </div>
            </div>

            {/* Right: 1~3 Episode Roadmap */}
            <div className="space-y-3.5 lg:col-span-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.16em] text-zinc-500">
                    EPISODE ROADMAP
                  </p>
                  <h3 className="mt-0.5 text-sm font-semibold text-white">
                    에피소드 타임라인 (1화 블라인드 → 2·3화 대면 데이트)
                  </h3>
                </div>
                <span className="text-[11px] text-zinc-500">
                  4~5턴 호감도 돌파 시 히든 엔딩 발동
                </span>
              </div>

              <div className="space-y-3">
                {activeChar.episodes.map((ep) => {
                  const unlocked =
                    ep.episode === 1
                      ? true
                      : isChosenActive &&
                        (activeProgress?.unlockedEpisode || 1) >= ep.episode;
                  const completed = Boolean(
                    activeProgress?.completedEpisodes.includes(ep.episode) ||
                      (ep.episode === 1 && isActiveRevealed),
                  );
                  const blindBlocked =
                    ep.episode === 1 &&
                    Boolean(
                      isActiveRevealed || activeProgress?.finalizedResultCard,
                    );
                  const isOngoingThis =
                    hasOngoingSession &&
                    activeProgress?.activeSession?.episode === ep.episode;

                  return (
                    <div
                      key={ep.episode}
                      className={`rounded-2xl border p-4 transition ${
                        unlocked
                          ? "border-white/[0.1] bg-white/[0.025] hover:border-white/[0.18]"
                          : "border-white/[0.05] bg-black/30 opacity-55"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                              EP.0{ep.episode}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                                ep.episode === 1
                                  ? "border-white/10 bg-black/40 text-zinc-300"
                                  : "border-[#fe8fb5]/30 bg-[#fe8fb5]/10 text-pink-200"
                              }`}
                            >
                              {ep.stageTag}
                            </span>
                            <span className="text-xs text-zinc-500">
                              {ep.timeAndWeather}
                            </span>
                            {completed && (
                              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                                완료됨
                              </span>
                            )}
                            {!unlocked && (
                              <span className="text-[11px] text-zinc-500">
                                {ep.episode === 2
                                  ? "잠금 · 3명 1화 완료 후 최종 선택 시 해금"
                                  : "잠금 · 2화 완료 시 해금"}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-semibold tracking-tight text-white">
                            {ep.title}
                          </h4>
                          <p className="text-xs text-zinc-400">{ep.subtitle}</p>
                          <ul className="mt-2 space-y-1 text-[11px] text-zinc-500">
                            {ep.missions.map((m) => (
                              <li key={m} className="flex items-start gap-2">
                                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-zinc-500" />
                                <span>{m}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <span className="rounded-lg border border-white/[0.08] bg-black/50 px-2.5 py-1 font-mono text-[10px] text-zinc-400">
                            {ep.episode === 1
                              ? `UNLOCK ${ep.passScore}+`
                              : ep.episode === 3
                                ? `COUPLE ${ep.passScore}+`
                                : `NEXT ${ep.passScore}+`}
                          </span>
                          {unlocked &&
                            !completed &&
                            !isActiveEnded &&
                            !blindBlocked && (
                              <button
                                type="button"
                                disabled={loadingEpisode}
                                onClick={() =>
                                  isOngoingThis
                                    ? onResumeActive(activeChar.id)
                                    : onStartEpisode(activeChar.id, ep.episode)
                                }
                                className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                                  isOngoingThis
                                    ? "bg-white text-zinc-950 hover:bg-zinc-200"
                                    : isActiveOnHold
                                      ? "border border-amber-300/40 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25"
                                      : "border border-white/15 bg-white/[0.06] text-white hover:border-white/30 hover:bg-white/[0.12]"
                                }`}
                              >
                                {isOngoingThis
                                  ? "대화 이어하기"
                                  : isActiveOnHold
                                    ? "보류 풀고 입장"
                                    : ep.episode === 1
                                      ? "블라인드 입장"
                                      : "대면 데이트 입장"}
                              </button>
                            )}
                          {completed && (
                            <span className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-medium text-emerald-300">
                              대화 완료
                            </span>
                          )}
                          {(isActiveEnded || blindBlocked) &&
                            !completed &&
                            unlocked && (
                              <span className="rounded-xl border border-white/[0.08] bg-black/40 px-3 py-1.5 text-[11px] text-zinc-500">
                                인연 종료
                              </span>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </BlurFade>
    </div>
  );
}
