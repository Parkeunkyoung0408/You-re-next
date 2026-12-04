"use client";

import { toNovelMemory } from "@/lib/dating/memoryText";
import { useCharacterVoice } from "@/components/dating/useCharacterVoice";
import { DATING_CHARACTERS } from "@/lib/dating/characters";
import { hasFinishedEpisode1 } from "@/lib/dating/engine";
import {
  AnimatedGradientText,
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

/** 이름 끝 글자 받침에 따라 조사를 고른다 (기본: 과/와) */
function withParticle(name: string, batchim = "과", noBatchim = "와"): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return noBatchim;
  return code % 28 === 0 ? noBatchim : batchim;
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
              

              <h1 className="text-3xl font-semibold leading-[1.25] tracking-tight text-white sm:text-5xl">
                가림막 너머엔 목소리뿐이었다.
                <br />
                그런데도,{" "}
                <AnimatedGradientText className="font-semibold">
                  심장이 먼저 반응했다.
                </AnimatedGradientText>
              </h1>

              <div className="space-y-3">
                <p className="max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                  실루엣 하나, 감각 힌트 세 개. 그게 내가 아는 그의 전부였다.
                  <br />
                  여섯 번의 대화 끝, 서로{" "}
                  <strong className="font-medium text-zinc-100">
                    「다음에도 너」
                  </strong>
                  를 고른다면 — 가림막이 걷힌다.
                </p>
                <p className="text-base font-medium italic text-pink-200 sm:text-lg">
                  ……이번엔, 내가 먼저 반칙해도 될까.
                </p>
              </div>

              <p className="max-w-xl text-xs leading-relaxed text-zinc-500">
                로그인 후 첫 매칭 상대 한 명의 얼굴은 무료로 공개돼요. 다른
                상대의 얼굴과 2·3화 대면 데이트는 시즌 패스로 열려요.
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
                세 사람과 1화를 모두 마치면,{" "}
                <strong className="font-medium text-amber-200">
                  2화 상대
                </strong>
                를 고를 수 있어요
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
                오늘, 가림막 너머의 세 사람
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                매칭 후 「보류하기」로 다른 사람을 먼저 만나 봐도 돼요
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
            <span role="status" className="text-xs text-zinc-400">{voice.error || (voice.playingId ? "목소리 재생 중" : "카드를 눌러 목소리를 들어 보세요")}</span>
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

      {/* 선택한 상대: 프로필 요약 + 1~3화 진행 */}
      <BlurFade delay={180}>
        <section className="rounded-3xl border border-white/[0.07] bg-zinc-950/60 p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* 왼쪽: 누구인지 · 한 마디 · 기억 · 다음 행동 */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              <div className="flex items-center gap-4">
                <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-white/[0.12] bg-zinc-900">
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
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-2xl font-semibold tracking-tight text-white">
                      {activeChar.name}
                    </h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        isActiveRevealed
                          ? "bg-emerald-400/10 text-emerald-200"
                          : "bg-white/[0.06] text-zinc-400"
                      }`}
                    >
                      {isActiveRevealed ? "얼굴 공개" : "얼굴 비공개"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {activeChar.age}세 · {activeChar.job}
                  </p>
                </div>
              </div>

              <p className="text-base italic leading-relaxed text-zinc-200">
                “{activeChar.introQuote}”
              </p>

              {toNovelMemory(activeProgress?.memorySummary) && (
                <div>
                  <p className="text-[11px] font-semibold text-[#fe8fb5]">
                    {activeChar.name}
                    {withParticle(activeChar.name, "이", "가")} 기억하는 나
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {toNovelMemory(activeProgress?.memorySummary)}
                  </p>
                </div>
              )}

              <div className="mt-auto">
                {isActiveEnded ? (
                  <button
                    type="button"
                    onClick={() => onOpenLastCard(activeChar.id)}
                    className="ny-secondary w-full py-3 text-xs"
                  >
                    {activeProgress?.isFinalCouple
                      ? "커플 애프터 노트 보기"
                      : "마지막 애프터 노트 보기"}
                  </button>
                ) : hasOngoingSession ? (
                  <ShimmerButton
                    type="button"
                    disabled={loadingEpisode}
                    onClick={() => onResumeActive(activeChar.id)}
                    className="w-full"
                  >
                    {activeProgress.activeSession?.episode}화 이어서 대화하기
                  </ShimmerButton>
                ) : waitingForFinalChoice ? (
                  canEnterFinalChoice ? (
                    <ShimmerButton
                      type="button"
                      onClick={onEnterFinalChoice}
                      className="w-full"
                    >
                      2화 상대 고르기
                    </ShimmerButton>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenLastCard(activeChar.id)}
                      className="ny-secondary w-full py-3 text-xs"
                    >
                      1화 애프터 노트 보기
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
                    className="w-full"
                  >
                    {loadingEpisode
                      ? "준비 중…"
                      : `${activeProgress.unlockedEpisode}화 만나러 가기`}
                  </ShimmerButton>
                ) : (
                  <ShimmerButton
                    type="button"
                    disabled={loadingEpisode}
                    onClick={() => onStartEpisode(activeChar.id, 1)}
                    className="w-full"
                  >
                    {loadingEpisode
                      ? "준비 중…"
                      : `${activeChar.name}${withParticle(activeChar.name)} 1화 시작하기`}
                  </ShimmerButton>
                )}
              </div>
            </div>

            {/* 오른쪽: 회차 진행 (한 줄씩) */}
            <div className="flex flex-col lg:col-span-7">
              <p className="mb-3 text-xs font-semibold text-zinc-400">
                {activeChar.name}
                {withParticle(activeChar.name)}의 이야기
              </p>
              <ol className="flex flex-1 flex-col divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07]">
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
                  const playable =
                    unlocked && !completed && !isActiveEnded && !blindBlocked;

                  return (
                    <li
                      key={ep.episode}
                      className={`flex flex-1 items-center gap-4 px-4 py-4 sm:px-5 ${
                        unlocked ? "" : "opacity-50"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                          completed
                            ? "bg-emerald-400/15 text-emerald-300"
                            : playable
                              ? "bg-[#fe8fb5]/20 text-pink-100"
                              : "bg-white/[0.05] text-zinc-500"
                        }`}
                      >
                        {completed ? "✓" : ep.episode}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-zinc-500">
                          {ep.episode}화 · {ep.stageTag}
                        </p>
                        <p className="truncate text-sm font-medium text-white">
                          {ep.title}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-[11px]">
                        {playable ? (
                          <button
                            type="button"
                            disabled={loadingEpisode}
                            onClick={() =>
                              isOngoingThis
                                ? onResumeActive(activeChar.id)
                                : onStartEpisode(activeChar.id, ep.episode)
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                              isOngoingThis
                                ? "bg-white text-zinc-950 hover:bg-zinc-200"
                                : isActiveOnHold
                                  ? "border border-amber-300/40 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25"
                                  : "border border-white/15 text-white hover:bg-white/[0.08]"
                            }`}
                          >
                            {isOngoingThis
                              ? "이어하기"
                              : isActiveOnHold
                                ? "보류 풀고 입장"
                                : "입장"}
                          </button>
                        ) : completed ? (
                          <span className="text-emerald-300">완료</span>
                        ) : !unlocked ? (
                          <span className="text-zinc-500">
                            {ep.episode === 2 ? "최종 선택 후" : "2화 후"}
                          </span>
                        ) : (
                          <span className="text-zinc-500">인연 종료</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </section>
      </BlurFade>
    </div>
  );
}
