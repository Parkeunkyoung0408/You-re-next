"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DotPattern } from "@/components/ui/magic-ui";
import {
  DATING_CHARACTERS,
  getCharacterById,
  getEpisodeScenario,
} from "@/lib/dating/characters";
import {
  buildPersonalizedOpeningFallback,
  computeMoodSignal,
  evaluateSeasonFinalChoice,
  hasFinishedEpisode1,
  pickRivalTemptationPing,
} from "@/lib/dating/engine";
import {
  createEpisodeSession,
  createInitialDatingStore,
  createInitialProgress,
  loadDatingStore,
  saveDatingStore,
  startNewSeason,
} from "@/lib/dating/storage";
import {
  type DatingChatResponse,
  type DatingNovelBook,
  type DatingStoreState,
  type EndingType,
  type EpisodeNumber,
  type MoodSignal,
  type ResultCard,
} from "@/lib/dating/types";
import CharacterGallery from "./CharacterGallery";
import EpisodeChat from "./EpisodeChat";
import FinalChoiceStage from "./FinalChoiceStage";
import NovelReaderStage from "./NovelReaderStage";
import RevealOverlay from "./RevealOverlay";
import RivalPingOverlay from "./RivalPingOverlay";
import ResultCardModal from "./ResultCardModal";
import ResultArchive from "./ResultArchive";
import SeasonPassModal from "./SeasonPassModal";
import { ensureFreshSession, signInWithKakao, signOut } from "@/lib/authClient";
import { fetchPassStatus, isPaywallResponse } from "@/lib/passClient";
import { track, trackMilestone } from "@/lib/analytics";
import PassActivatedSheet from "./PassActivatedSheet";

import { visibleDatingStore, type RevealAccess } from "@/lib/dating/revealAccess";

type DatingView = "gallery" | "chat" | "final" | "novel" | "archive";

/** 패스가 없어 막힌 동작 — 결제 후(또는 이미 보유 확인 시) 다시 시도하는 데 쓴다 */
interface BlockedEpisode {
  characterId: string;
  episode: EpisodeNumber;
  options?: { switchedFromName?: string; forceAllow?: boolean };
}

const PAYWALL_ERROR_MESSAGE =
  "2화부터는 시즌 1 올인원 패스가 필요해요.";

export default function DatingApp() {
  const [rawStore, setStore] = useState<DatingStoreState>(createInitialDatingStore);
  const [revealAccess, setRevealAccess] = useState<RevealAccess | null>(null);
  const authEpoch = useRef(0);
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<DatingView>("gallery");

  const [moodSignal, setMoodSignal] = useState<MoodSignal>("neutral");
  const [suggestedReplies, setSuggestedReplies] = useState<string[]>([]);
  const [loadingEpisode, setLoadingEpisode] = useState(false);
  const [sending, setSending] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState("");
  const [quotaHit, setQuotaHit] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const [revealModalEnding, setRevealModalEnding] =
    useState<EndingType | null>(null);
  const [activeNovelBookId, setActiveNovelBookId] = useState<string | null>(null);
  const [generatingNovel, setGeneratingNovel] = useState(false);
  const [novelError, setNovelError] = useState("");
  /** null: 닫힘. 객체: 열림 (blocked가 있으면 결제 후 그 회차로 이어감) */
  const [passModal, setPassModal] = useState<{
    blocked?: BlockedEpisode;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [showPassActivated, setShowPassActivated] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const store = visibleDatingStore(rawStore, signedIn ? revealAccess : null);

  useEffect(() => {
    let active = true;
    void ensureFreshSession().then((authenticated) => {
      if (active) {
        setSignedIn(authenticated);
        setAuthLoading(false);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hydrated || !signedIn) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/dating/reveal", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        let access = data as RevealAccess;
        if (!rawStore.legacyRevealOwnerId && rawStore.legacyRevealIds?.length) {
          const imported = await fetch("/api/dating/reveal", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ characterId: null, legacyIds: rawStore.legacyRevealIds }),
          });
          const result = await imported.json();
          if (!imported.ok) throw new Error(result.error);
          access = result;
          if (!cancelled) setStore(prev => ({ ...prev, legacyRevealOwnerId: access.userId }));
        }
        if (!access.freeCharacterId) {
          const firstMatch = [...rawStore.resultArchive].reverse().find(card => card.matched && card.revealProof);
          if (firstMatch) {
            const claimed = await fetch("/api/dating/reveal", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ characterId: firstMatch.characterId, proof: firstMatch.revealProof }),
            });
            const result = await claimed.json();
            if (!claimed.ok) throw new Error(result.error);
            access = result;
          }
        }
        if (!cancelled) setRevealAccess(access);
      } catch (err) {
        if (!cancelled) setNotice(err instanceof Error ? err.message : "얼굴 공개 권한을 불러오지 못했어요.");
      }
    })();
    return () => { cancelled = true; };
  }, [hydrated, signedIn, rawStore.legacyRevealOwnerId, rawStore.legacyRevealIds]);

  async function claimMatchedFace(card: ResultCard, showPaywall = false): Promise<boolean> {
    if (revealAccess?.unlockedCharacterIds.includes(card.characterId)) return true;
    if (!signedIn || !card.matched) return false;
    const epoch = authEpoch.current;
    try {
      if (!await ensureFreshSession()) { setSignedIn(false); setRevealAccess(null); return false; }
      const response = await fetch("/api/dating/reveal", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId: card.characterId, proof: card.revealProof }),
      });
      const data = await response.json();
      if (epoch !== authEpoch.current) return false;
      if (response.status === 402) {
        setRevealAccess(data);
        if (showPaywall) {
          window.sessionStorage.setItem("ny-paid-reveal", card.characterId);
          setShowResultModal(false); setPassModal({});
        }
        return false;
      }
      if (!response.ok) throw new Error(data.error);
      setRevealAccess(data);
      track("face_reveal", { character_id: card.characterId, episode: card.episode });
      return true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "얼굴을 공개하지 못했어요.");
      return false;
    }
  }

  async function handleRevealFace() {
    const card = rawStore.progressByCharacter[store.selectedCharacterId]?.finalizedResultCard;
    if (!card) return;
    if (!signedIn) {
      saveDatingStore(rawStore);
      window.sessionStorage.setItem("ny-pending-reveal", card.characterId);
      handleAuthClick();
      return;
    }
    if (await claimMatchedFace(card, true)) setRevealModalEnding(card.endingType);
  }

  useEffect(() => {
    if (!hydrated || !revealAccess) return;
    const id = window.sessionStorage.getItem("ny-pending-reveal");
    if (!id) return;
    window.sessionStorage.removeItem("ny-pending-reveal");
    setStore(prev => ({ ...prev, selectedCharacterId: id }));
    setShowResultModal(true);
    const card = rawStore.progressByCharacter[id]?.finalizedResultCard;
    if (card) void claimMatchedFace(card).then(revealed => {
      if (revealed) setRevealModalEnding(card.endingType);
    });
  }, [hydrated, revealAccess]);

  useEffect(() => {
    const clearAccount = () => {
      authEpoch.current += 1;
      setSignedIn(false);
      setRevealAccess(null);
      setRevealModalEnding(null);
      setView("gallery");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "ny-auth-session") clearAccount();
    };
    window.addEventListener("ny-auth-changed", clearAccount);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("ny-auth-changed", clearAccount);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function handleAuthClick() {
    if (signedIn) {
      signOut();
      setSignedIn(false);
      setRevealAccess(null);
      setRevealModalEnding(null);
      setNotice("로그아웃했어요.");
      return;
    }
    try {
      setAuthLoading(true);
      signInWithKakao();
    } catch (err) {
      setAuthLoading(false);
      setNotice(err instanceof Error ? err.message : "로그인을 시작하지 못했어요.");
    }
  }

  useEffect(() => {
    const loaded = loadDatingStore();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const charParam = params.get("character");
      if (charParam && getCharacterById(charParam)) {
        loaded.selectedCharacterId = charParam;
      }

      if (params.get("waitlist") === "return") {
        const progress = loaded.progressByCharacter[loaded.selectedCharacterId];
        if (progress?.finalizedResultCard) {
          setShowResultModal(true);
          if (progress.activeSession) setView("chat");
        }
        params.delete("waitlist");
        const query = params.toString();
        window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
      }

      // 로그인 메일 링크 / 결제 완료 후 돌아온 경우
      const passParam = params.get("pass");
      if (passParam === "activated") {
        const pendingFace = window.sessionStorage.getItem("ny-paid-reveal");
        if (pendingFace) {
          window.sessionStorage.setItem("ny-pending-reveal", pendingFace);
          window.sessionStorage.removeItem("ny-paid-reveal");
        }
        setShowPassActivated(true);
      } else if (passParam === "resume") {
        setPassModal({});
      }
      if (passParam) {
        params.delete("pass");
        const qs = params.toString();
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${qs ? `?${qs}` : ""}`,
        );
      }
    }
    setStore(loaded);
    setHydrated(true);
  }, []);

  /** 유료 API가 "로그인/결제 필요"로 응답했을 때 패스 안내를 띄운다 */
  function openPaywallFromResponse(data: unknown): boolean {
    if (!isPaywallResponse(data)) return false;
    setPassModal({});
    return true;
  }

  useEffect(() => {
    if (!hydrated) return;
    saveDatingStore(rawStore);
  }, [rawStore, hydrated]);

  const activeCharacter =
    getCharacterById(store.selectedCharacterId) || DATING_CHARACTERS[0];
  const activeProgress =
    store.progressByCharacter[activeCharacter.id] ||
    createInitialProgress(activeCharacter.id);
  const activeSession = activeProgress.activeSession;
  const chosenPartnerId = store.chosenPartnerId ?? null;
  const ep1CompletedCount = DATING_CHARACTERS.filter((c) =>
    hasFinishedEpisode1(store.progressByCharacter[c.id]),
  ).length;
  const canEnterFinalChoice = ep1CompletedCount === DATING_CHARACTERS.length;
  const remainingForFinalCount = Math.max(
    0,
    DATING_CHARACTERS.length - ep1CompletedCount,
  );
  const seasonFinalResult = store.seasonFinalResult ?? null;

  const updateCharacterProgress = (
    characterId: string,
    updater: (
      prev: DatingStoreState["progressByCharacter"][string],
    ) => DatingStoreState["progressByCharacter"][string],
  ) => {
    setStore((prev) => {
      const current =
        prev.progressByCharacter[characterId] ||
        createInitialProgress(characterId);
      return {
        ...prev,
        progressByCharacter: {
          ...prev.progressByCharacter,
          [characterId]: updater(current),
        },
      };
    });
  };

  /** 회차 결과 (엔딩 분포·완주율·매칭률) */
  function trackEpisodeEnd(card: ResultCard) {
    trackMilestone("episode_end", store.progressByCharacter[card.characterId]?.activeSession?.analyticsRunId, {
      character_id: card.characterId,
      episode: card.episode,
      ending_type: card.endingType ?? "UNKNOWN",
      matched: Boolean(card.matched),
      final_affinity: card.finalAffinity,
      demo_mode: store.demoMode,
    });
  }

  async function startEpisode(
    characterId: string,
    episode: EpisodeNumber,
    options?: { switchedFromName?: string; forceAllow?: boolean },
  ) {
    if (store.seasonFinalResult?.endingTier === "SOLO") {
      setView("final");
      return;
    }
    if (
      !options?.forceAllow &&
      episode > 1 &&
      chosenPartnerId !== characterId
    ) {
      if (canEnterFinalChoice && !chosenPartnerId) {
        setView("final");
      }
      return;
    }
    const character = getCharacterById(characterId) || DATING_CHARACTERS[0];
    const progress =
      store.progressByCharacter[character.id] ||
      createInitialProgress(character.id);

    const alreadyEnded =
      !options?.forceAllow &&
      Boolean(
        progress.isEnded ||
          progress.isFinalCouple ||
          (progress.finalizedResultCard &&
            !progress.finalizedResultCard.matched),
      );
    const alreadyDoneEpisode = progress.completedEpisodes.includes(episode);
    const blindAlreadyLocked =
      episode === 1 &&
      Boolean(progress.isRevealed || progress.finalizedResultCard);

    if (alreadyEnded || alreadyDoneEpisode || blindAlreadyLocked) {
      if (progress.finalizedResultCard) {
        setStore((prev) => ({ ...prev, selectedCharacterId: character.id }));
        setShowResultModal(true);
      }
      return;
    }

    // 2화부터는 패스 확인 — 대화방에 들어간 뒤 오류로 막히지 않도록 입장 전에 확인한다.
    // (체험 모드에서도 동일하게 적용)
    if (episode > 1) {
      setLoadingEpisode(true);
      const pass = await fetchPassStatus();
      setLoadingEpisode(false);
      if (pass && pass.strict && !pass.hasSeason1Pass) {
        setShowResultModal(false);
        setPassModal({
          blocked: { characterId: character.id, episode, options },
        });
        return;
      }
    }

    setLoadingEpisode(true);
    setError("");
    setQuotaHit(false);
    setSuggestedReplies([]);
    setShowResultModal(false);
    setRevealModalEnding(null);

    const carriedMemory = episode === 1 ? "" : progress.memorySummary;
    const wasOnHold = Boolean(progress.isOnHold && episode > 1);
    const switchedFromName = options?.switchedFromName;
    let openingText = buildPersonalizedOpeningFallback(
      character,
      episode,
      carriedMemory,
      wasOnHold,
      switchedFromName,
    );

    if (
      episode > 1 &&
      (carriedMemory.trim() || wasOnHold || switchedFromName) &&
      !store.demoMode
    ) {
      try {
        const res = await fetch("/api/dating/opening", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: character.id,
            episode,
            memorySummary: carriedMemory,
            wasOnHold,
            switchedFromName,
            demoMode: store.demoMode,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { opening?: string };
          if (data.opening?.trim()) {
            openingText = data.opening.trim();
          }
        }
      } catch {
        // Fallback opening already prepared
      }
    }

    const session = createEpisodeSession({
      characterId: character.id,
      episode,
      openingText,
      carriedAffinity: progress.carriedAffinity,
      memorySummary: carriedMemory,
      isCharacterRevealed: episode > 1 ? true : progress.isRevealed,
    });
    session.analyticsRunId = crypto.randomUUID();

    const scenario = getEpisodeScenario(character, episode);
    setMoodSignal(computeMoodSignal(session.affinity, scenario.passScore, 0));

    setStore((prev) => ({
      ...prev,
      selectedCharacterId: character.id,
      progressByCharacter: {
        ...prev.progressByCharacter,
        [character.id]: {
          ...(prev.progressByCharacter[character.id] ||
            createInitialProgress(character.id)),
          isOnHold: false,
          isEnded: false,
          activeSession: session,
          timeLeapSnapshot: null,
          pendingResultCard: null,
          finalizedResultCard: null,
        },
      },
    }));

    track("episode_start", {
      episode_run_id: session.analyticsRunId,
      character_id: character.id,
      episode,
      demo_mode: store.demoMode,
      switched: Boolean(switchedFromName),
    });
    setLoadingEpisode(false);
    setView("chat");
  }

  function handleResumeActive(characterId: string) {
    const char = getCharacterById(characterId) || DATING_CHARACTERS[0];
    const prog = store.progressByCharacter[char.id];
    if (!prog?.activeSession) {
      void startEpisode(char.id, prog?.unlockedEpisode || 1);
      return;
    }
    const scenario = getEpisodeScenario(char, prog.activeSession.episode);
    setMoodSignal(
      computeMoodSignal(prog.activeSession.affinity, scenario.passScore, 0),
    );
    setStore((prev) => ({ ...prev, selectedCharacterId: char.id }));
    setSuggestedReplies([]);
    setError("");
    setView("chat");
  }

  function pickNextCandidateId(
    currentId: string,
    progressMap: DatingStoreState["progressByCharacter"],
  ): string {
    const others = DATING_CHARACTERS.filter((c) => c.id !== currentId);
    const fresh = others.find((c) => {
      const p = progressMap[c.id];
      return !p?.isEnded && !p?.isFinalCouple && !p?.isOnHold;
    });
    if (fresh) return fresh.id;
    const active = others.find((c) => {
      const p = progressMap[c.id];
      return !p?.isEnded && !p?.isFinalCouple;
    });
    return active?.id || currentId;
  }

  function handleHoldAndExplore() {
    const charId = activeCharacter.id;
    setShowResultModal(false);
    setRevealModalEnding(null);
    setSuggestedReplies([]);
    setStore((prev) => {
      const cur =
        prev.progressByCharacter[charId] || createInitialProgress(charId);
      const nextProgressMap = {
        ...prev.progressByCharacter,
        [charId]: {
          ...cur,
          isOnHold: true,
          isEnded: false,
          activeSession: null,
        },
      };
      return {
        ...prev,
        selectedCharacterId: pickNextCandidateId(charId, nextProgressMap),
        progressByCharacter: nextProgressMap,
      };
    });
    setView("gallery");
  }

  function handleExploreOthers() {
    const charId = activeCharacter.id;
    setShowResultModal(false);
    setRevealModalEnding(null);
    setSuggestedReplies([]);
    setStore((prev) => {
      const cur =
        prev.progressByCharacter[charId] || createInitialProgress(charId);
      const card = cur.finalizedResultCard;
      const shouldHold = Boolean(card && card.matched && card.episode < 3);
      const shouldEnd = Boolean(
        cur.isEnded ||
          cur.isFinalCouple ||
          (card && (!card.matched || card.isFinalCouple)),
      );
      const nextProgressMap = {
        ...prev.progressByCharacter,
        [charId]: {
          ...cur,
          isOnHold: shouldEnd ? false : shouldHold ? true : cur.isOnHold,
          isEnded: shouldEnd,
          activeSession: card ? null : cur.activeSession,
        },
      };
      return {
        ...prev,
        selectedCharacterId: pickNextCandidateId(charId, nextProgressMap),
        progressByCharacter: nextProgressMap,
      };
    });
    setView("gallery");
  }

  function handleStartNewSeason() {
    if (
      !window.confirm(
        "새 시즌을 시작할까요? 모든 캐릭터가 1화 블라인드 상태로 초기화됩니다. (엔딩 도감 기록은 유지돼요)",
      )
    ) {
      return;
    }
    setStore((prev) => startNewSeason(prev));
    setSuggestedReplies([]);
    setMoodSignal("neutral");
    setShowResultModal(false);
    setRevealModalEnding(null);
    setError("");
    setQuotaHit(false);
    setView("gallery");
  }

  function handleConfirmSeasonFinal(chosenCharacterId: string | null) {
    const result = evaluateSeasonFinalChoice({
      chosenCharacterId,
      progressByCharacter: store.progressByCharacter,
    });
    setStore((prev) => {
      const nextProgressMap: Record<string, typeof prev.progressByCharacter[string]> = {};
      for (const char of DATING_CHARACTERS) {
        const cur =
          prev.progressByCharacter[char.id] || createInitialProgress(char.id);
        if (!chosenCharacterId) {
          // Solo ending: close out all 3 characters for this season
          nextProgressMap[char.id] = {
            ...cur,
            isOnHold: false,
            isEnded: true,
            activeSession: null,
          };
        } else if (char.id === chosenCharacterId) {
          // Chosen partner: unlock EP.02 to continue dating!
          nextProgressMap[char.id] = {
            ...cur,
            isOnHold: false,
            isEnded: false,
            unlockedEpisode: Math.max(cur.unlockedEpisode, 2) as EpisodeNumber,
            activeSession: null,
          };
        } else {
          // Unchosen 2 men: gracefully ended for this season
          nextProgressMap[char.id] = {
            ...cur,
            isOnHold: false,
            isEnded: true,
            activeSession: null,
          };
        }
      }
      return {
        ...prev,
        selectedCharacterId: chosenCharacterId || prev.selectedCharacterId,
        chosenPartnerId: chosenCharacterId,
        progressByCharacter: nextProgressMap,
        seasonFinalResult: result,
      };
    });
  }

  function handleCloseResultModal() {
    const charId = activeCharacter.id;
    setShowResultModal(false);

    // 채팅 화면에서 연 카드라면, 닫는 순간 세션이 비워져 화면이 텅 빈다.
    // 다음 단계로 보낸다: 세 명 1화를 다 마쳤고 아직 상대를 안 골랐으면 최종 선택, 아니면 로비.
    // (로비·도감 등 다른 화면에서 연 카드는 그 자리에 그대로 둔다)
    if (view === "chat") {
      setView(
        canEnterFinalChoice && !chosenPartnerId && !seasonFinalResult
          ? "final"
          : "gallery",
      );
    }
    setStore((prev) => {
      const cur = prev.progressByCharacter[charId];
      if (!cur?.finalizedResultCard) return prev;
      const card = cur.finalizedResultCard;
      const shouldHold = Boolean(card.matched && card.episode < 3);
      const shouldEnd = Boolean(
        cur.isEnded ||
          cur.isFinalCouple ||
          !card.matched ||
          card.isFinalCouple,
      );
      return {
        ...prev,
        progressByCharacter: {
          ...prev.progressByCharacter,
          [charId]: {
            ...cur,
            isOnHold: shouldEnd ? false : shouldHold ? true : cur.isOnHold,
            isEnded: shouldEnd,
            activeSession: null,
          },
        },
      };
    });
  }

  function handleDeclineRivalPing() {
    setStore((prev) => ({
      ...prev,
      rivalPingTriggered: true,
      pendingRivalPing: null,
    }));
  }

  async function handleAcceptRivalSwitch() {
    const ping = store.pendingRivalPing;
    if (!ping || store.hasSwitchedPartner || loadingEpisode) return;

    const rivalId = ping.rivalCharacterId;
    const oldPartnerId = ping.fromPartnerId;

    setStore((prev) => {
      const oldCur =
        prev.progressByCharacter[oldPartnerId] ||
        createInitialProgress(oldPartnerId);
      const rivalCur =
        prev.progressByCharacter[rivalId] || createInitialProgress(rivalId);
      return {
        ...prev,
        selectedCharacterId: rivalId,
        chosenPartnerId: rivalId,
        hasSwitchedPartner: true,
        rivalPingTriggered: true,
        pendingRivalPing: null,
        progressByCharacter: {
          ...prev.progressByCharacter,
          [oldPartnerId]: {
            ...oldCur,
            isOnHold: false,
            isEnded: true,
            activeSession: null,
          },
          [rivalId]: {
            ...rivalCur,
            isOnHold: false,
            isEnded: false,
            switchedFromName: ping.fromPartnerName,
            unlockedEpisode: Math.max(rivalCur.unlockedEpisode, 2) as EpisodeNumber,
            activeSession: null,
          },
        },
      };
    });

    await startEpisode(rivalId, 2, {
      switchedFromName: ping.fromPartnerName,
      forceAllow: true,
    });
  }

  async function handleGenerateNovelBook(
    characterId: string,
    card: ResultCard,
  ) {
    if (generatingNovel) return;
    const prog =
      store.progressByCharacter[characterId] ||
      createInitialProgress(characterId);
    setShowResultModal(false);
    setNovelError("");
    setGeneratingNovel(true);
    setView("novel");

    const episodeLogs = {
      ...(prog.episodeLogs || {}),
      ...(prog.activeSession
        ? { [prog.activeSession.episode]: prog.activeSession.history }
        : {}),
    };

    try {
      await ensureFreshSession();
      const res = await fetch("/api/dating/novel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId,
          endingTier: card.endingTier || "NORMAL",
          endingTitle: card.endingTitle || "다음은 너",
          memorySummary: prog.memorySummary || "",
          episodeLogs: {
            "1": episodeLogs[1],
            "2": episodeLogs[2],
            "3": episodeLogs[3],
          },
          hadSwitchTwist: Boolean(prog.switchedFromName),
          switchedFromName: prog.switchedFromName || null,
          demoMode: store.demoMode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.book) {
        if (openPaywallFromResponse(data)) {
          throw new Error("웹소설은 시즌 1 올인원 패스로 열려요.");
        }
        throw new Error(data.error || "소설을 집필하지 못했어요.");
      }
      const createdBook = data.book as DatingNovelBook;
      setStore((prev) => ({
        ...prev,
        novelBooks: [createdBook, ...(prev.novelBooks || [])].slice(0, 20),
      }));
      setActiveNovelBookId(createdBook.id);
    } catch (err) {
      setNovelError(
        err instanceof Error ? err.message : "소설 집필 중 오류가 발생했어요.",
      );
    } finally {
      setGeneratingNovel(false);
    }
  }

  function handleUpdateNovelIllustration(
    bookId: string,
    chapterNumber: number,
    imageUrl: string,
  ) {
    setStore((prev) => ({
      ...prev,
      novelBooks: (prev.novelBooks || []).map((book) =>
        book.id !== bookId
          ? book
          : {
              ...book,
              chapters: book.chapters.map((ch) =>
                ch.chapterNumber === chapterNumber
                  ? { ...ch, illustrationUrl: imageUrl }
                  : ch,
              ),
            },
      ),
    }));
  }

  function handleOpenLastCard(characterId: string) {
    setStore((prev) => ({ ...prev, selectedCharacterId: characterId }));
    setShowResultModal(true);
  }

  async function handleSendMessage(text: string) {
    if (!activeSession || sending || finalizing) return;
    setSending(true);
    setError("");
    setQuotaHit(false);

    const charId = activeCharacter.id;
    const wasRevealedBefore = Boolean(activeProgress.isRevealed);
    const optimisticHistory = [
      ...activeSession.history,
      { role: "user" as const, text },
    ];

    updateCharacterProgress(charId, (p) =>
      p.activeSession
        ? {
            ...p,
            activeSession: {
              ...p.activeSession,
              history: optimisticHistory,
            },
          }
        : p,
    );

    try {
      if (activeSession.episode > 1) await ensureFreshSession();
      const res = await fetch("/api/dating/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          userWantsNextDate: false,
          unlockedHiddenEnding: activeProgress.unlockedHiddenEnding,
          demoMode: store.demoMode,
          session: activeSession,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (
          res.status === 429 ||
          res.status === 503 ||
          data.code === "QUOTA_EXCEEDED" ||
          data.code === "MODEL_OVERLOADED"
        ) {
          setQuotaHit(true);
          track("ai_quota_hit", { status: res.status, code: data.code ?? "" });
        }
        if (openPaywallFromResponse(data)) {
          throw new Error(PAYWALL_ERROR_MESSAGE);
        }
        throw new Error(data.error || "답장을 받지 못했어요. 다시 시도해 주세요.");
      }

      const payload = data as DatingChatResponse;
      if (activeSession.turn === 0) {
        trackMilestone("first_message", activeSession.analyticsRunId, { character_id: charId, episode: activeSession.episode, demo_mode: store.demoMode });
      }
      setMoodSignal(payload.moodSignal);
      setSuggestedReplies(payload.suggestedReplies ?? []);

      const updatedSession = {
        ...activeSession,
        turn: payload.turn,
        affinity: payload.affinity,
        warningCount: payload.warningCount,
        isForcedExit: payload.isForcedExit,
        isCharacterRevealed:
          payload.isCharacterRevealed || activeSession.isCharacterRevealed,
        endingType: payload.endingType,
        memorySummary: payload.updatedMemorySummary,
        history: [
          ...optimisticHistory,
          {
            role: "model" as const,
            text: payload.reply,
            ...(payload.turnThought ? { turnThought: payload.turnThought } : {}),
          },
        ],
      };

      // Branch 1: FORCED_EXIT -> immediate end, NO visual reveal
      if (payload.endingType === "FORCED_EXIT" && payload.resultCard) {
        const forcedCard = payload.resultCard;
        trackEpisodeEnd(forcedCard);
        setStore((prev) => {
          const cur =
            prev.progressByCharacter[charId] || createInitialProgress(charId);
          const completedEpisodes = Array.from(
            new Set<EpisodeNumber>([
              ...cur.completedEpisodes,
              activeSession.episode,
            ]),
          ).sort();
          return {
            ...prev,
            progressByCharacter: {
              ...prev.progressByCharacter,
              [charId]: {
                ...cur,
                completedEpisodes,
                episodeLogs: {
                  ...(cur.episodeLogs || {}),
                  [activeSession.episode]: updatedSession.history,
                },
                isOnHold: false,
                isEnded: true,
                activeSession: updatedSession,
                pendingResultCard: forcedCard,
                finalizedResultCard: forcedCard,
              },
            },
            resultArchive: [forcedCard, ...prev.resultArchive].slice(0, 60),
          };
        });
        setShowResultModal(true);
        return;
      }

      // Branch 2: EARLY_MATCH (Hidden Ending on Turns 4~5) -> Immediate match & First Reveal!
      if (payload.endingType === "EARLY_MATCH" && payload.resultCard) {
        const earlyCard = payload.resultCard;
        trackEpisodeEnd(earlyCard);
        const newlyRevealed = !wasRevealedBefore && await claimMatchedFace(earlyCard);

        setStore((prev) => {
          const cur =
            prev.progressByCharacter[charId] || createInitialProgress(charId);
          const nextUnlocked: EpisodeNumber = payload.nextEpisode
            ? (Math.max(
                cur.unlockedEpisode,
                payload.nextEpisode,
              ) as EpisodeNumber)
            : cur.unlockedEpisode;
          const completedEpisodes = Array.from(
            new Set<EpisodeNumber>([
              ...cur.completedEpisodes,
              activeSession.episode,
            ]),
          ).sort();

          return {
            ...prev,
            progressByCharacter: {
              ...prev.progressByCharacter,
              [charId]: {
                ...cur,
                isRevealed: cur.isRevealed || payload.isCharacterRevealed,
                unlockedHiddenEnding: true,
                unlockedEpisode: nextUnlocked,
                completedEpisodes,
                episodeLogs: {
                  ...(cur.episodeLogs || {}),
                  [activeSession.episode]: updatedSession.history,
                },
                isFinalCouple:
                  cur.isFinalCouple || Boolean(earlyCard.isFinalCouple),
                isOnHold: !earlyCard.isFinalCouple && activeSession.episode < 3,
                isEnded: Boolean(earlyCard.isFinalCouple),
                carriedAffinity: payload.affinity,
                memorySummary: payload.updatedMemorySummary,
                activeSession: updatedSession,
                pendingResultCard: earlyCard,
                finalizedResultCard: earlyCard,
              },
            },
            resultArchive: [earlyCard, ...prev.resultArchive].slice(0, 60),
          };
        });

        if (newlyRevealed) {
          setRevealModalEnding("EARLY_MATCH");
        } else {
          setShowResultModal(true);
        }
        return;
      }

      // Branch 3: Normal progression (Turns 1~6)
      // On EP.02 Turn 3 (mid-date), trigger a 1-time random secret DM from an unchosen revealed rival!
      const shouldCheckRivalPing =
        activeSession.episode === 2 &&
        payload.turn === 3 &&
        !payload.isEpisodeEnd &&
        !store.hasSwitchedPartner &&
        !store.rivalPingTriggered &&
        !store.pendingRivalPing;

      const rivalPing = shouldCheckRivalPing
        ? pickRivalTemptationPing({
            currentPartnerId: charId,
            progressByCharacter: store.progressByCharacter,
            hasSwitchedPartner: store.hasSwitchedPartner,
            rivalPingTriggered: store.rivalPingTriggered,
          })
        : null;

      setStore((prev) => {
        const p = prev.progressByCharacter[charId];
        if (!p?.activeSession) return prev;
        return {
          ...prev,
          ...(rivalPing
            ? {
                rivalPingTriggered: true,
                pendingRivalPing: rivalPing,
              }
            : {}),
          progressByCharacter: {
            ...prev.progressByCharacter,
            [charId]: {
              ...p,
              activeSession: updatedSession,
              timeLeapSnapshot:
                payload.turn === 4 ? updatedSession : p.timeLeapSnapshot,
              pendingResultCard: payload.resultCard ?? p.pendingResultCard,
            },
          },
        };
      });
    } catch (err) {
      updateCharacterProgress(charId, (p) =>
        p.activeSession
          ? {
              ...p,
              activeSession: activeSession,
            }
          : p,
      );
      setError(
        err instanceof Error ? err.message : "대화 전송 중 오류가 발생했어요.",
      );
    } finally {
      setSending(false);
    }
  }

  async function handleFinalChoice(wantsNextDate: boolean) {
    if (!activeSession || finalizing || sending) return;
    setFinalizing(true);
    setError("");

    const charId = activeCharacter.id;
    const wasRevealedBefore = Boolean(activeProgress.isRevealed);

    try {
      if (activeSession.episode > 1) await ensureFreshSession();
      const res = await fetch("/api/dating/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "final_choice",
          message: "",
          userWantsNextDate: wantsNextDate,
          unlockedHiddenEnding: activeProgress.unlockedHiddenEnding,
          demoMode: store.demoMode,
          pendingCard: activeProgress.pendingResultCard,
          session: activeSession,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (openPaywallFromResponse(data)) {
          throw new Error(PAYWALL_ERROR_MESSAGE);
        }
        throw new Error(data.error || "최종 선택 결과를 불러오지 못했어요.");
      }

      const payload = data as DatingChatResponse;
      const card = payload.resultCard;
      if (!card) {
        throw new Error("결과 카드 데이터가 비어 있습니다.");
      }
      trackEpisodeEnd(card);

      const newlyRevealed =
        !wasRevealedBefore && card.matched && await claimMatchedFace(card);

      setStore((prev) => {
        const cur =
          prev.progressByCharacter[charId] || createInitialProgress(charId);
        const nextUnlocked: EpisodeNumber =
          payload.isMatched && payload.nextEpisode
            ? (Math.max(
                cur.unlockedEpisode,
                payload.nextEpisode,
              ) as EpisodeNumber)
            : cur.unlockedEpisode;

        const completedEpisodes = Array.from(
          new Set<EpisodeNumber>([
            ...cur.completedEpisodes,
            activeSession.episode,
          ]),
        ).sort();

        return {
          ...prev,
          progressByCharacter: {
            ...prev.progressByCharacter,
            [charId]: {
              ...cur,
              isRevealed: cur.isRevealed || payload.isCharacterRevealed,
              unlockedEpisode: nextUnlocked,
              completedEpisodes,
              episodeLogs: {
                ...(cur.episodeLogs || {}),
                [activeSession.episode]: activeSession.history,
              },
              isFinalCouple:
                cur.isFinalCouple || Boolean(card.isFinalCouple),
              isOnHold: Boolean(payload.isMatched && activeSession.episode < 3),
              isEnded: !payload.isMatched || Boolean(card.isFinalCouple),
              carriedAffinity: payload.isMatched
                ? payload.affinity
                : cur.carriedAffinity,
              memorySummary: payload.isMatched
                ? payload.updatedMemorySummary
                : cur.memorySummary,
              activeSession: cur.activeSession
                ? {
                    ...cur.activeSession,
                    isCharacterRevealed:
                      cur.activeSession.isCharacterRevealed ||
                      payload.isCharacterRevealed,
                  }
                : null,
              finalizedResultCard: card,
            },
          },
          resultArchive: [card, ...prev.resultArchive].slice(0, 60),
        };
      });

      // Trigger cinematic Blur Reveal animation on first unlock!
      if (newlyRevealed) {
        setRevealModalEnding("NORMAL_END");
      } else {
        setShowResultModal(true);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "최종 선택 처리에 실패했어요.",
      );
    } finally {
      setFinalizing(false);
    }
  }

  return (
    <div className="ny-app relative min-h-screen overflow-x-clip text-zinc-100">
      {/* Magic UI Background Layer: DotPattern + Radial Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <DotPattern
          width={22}
          height={22}
          cr={1}
          className="fill-white/[0.12] [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,#000_45%,transparent_100%)]"
        />
        <div
          className="absolute -top-32 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full opacity-40 blur-[120px]"
          style={{
            background:
              "linear-gradient(90deg, rgba(156,64,255,0.35), rgba(254,143,181,0.35), rgba(255,170,64,0.25))",
          }}
        />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setView("gallery")}
            className="group flex items-center gap-3 text-left"
          >
            <img
              src="/brand/next-is-you-icon.jpg"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-lg object-cover"
            />
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-semibold tracking-tight text-white">
                  다음은 너
                  <span className="bg-gradient-to-r from-[#fe8fb5] to-[#9c40ff] bg-clip-text text-transparent">
                    .
                  </span>
                </span>
                <span className="hidden font-mono text-[10px] font-medium tracking-[0.18em] text-zinc-400 sm:inline">
                  BLIND-TO-REVEAL
                </span>
              </div>
              <p className="text-[11px] text-zinc-500">
                얼굴 없이 시작하는 블라인드 소개팅
              </p>
            </div>
          </button>

          <nav
            className="flex flex-wrap items-center gap-1 sm:gap-1.5"
            aria-label="다음은 너 메인 메뉴"
          >
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-white/[0.04] hover:text-zinc-100"
            >
              <span>소개</span>
            </Link>

            <button
              type="button"
              onClick={() => setView("gallery")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                view === "gallery"
                  ? "border-white/[0.14] bg-white/[0.09] text-white"
                  : "border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
              }`}
            >
              <span>블라인드 로비</span>
            </button>

            {activeSession &&
              !activeProgress.finalizedResultCard &&
              !activeProgress.isEnded && (
                <button
                  type="button"
                  onClick={() => setView("chat")}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    view === "chat"
                      ? "border-white/[0.14] bg-white/[0.09] text-white"
                      : "border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#fe8fb5] animate-pulse" />
                  <span>소개팅 룸</span>
                </button>
              )}

            {(canEnterFinalChoice || Boolean(seasonFinalResult)) && (
              <button
                type="button"
                onClick={() => setView("final")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  view === "final"
                    ? "border-white/90 bg-white text-zinc-950"
                    : "border-[#fe8fb5]/35 bg-[#fe8fb5]/10 text-pink-100 hover:bg-[#fe8fb5]/20"
                }`}
              >
                <span>최종 선택</span>
              </button>
            )}

            {((store.novelBooks && store.novelBooks.length > 0) ||
              generatingNovel) && (
              <button
                type="button"
                onClick={() => setView("novel")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  view === "novel"
                    ? "border-amber-300/30 bg-amber-300/15 text-amber-100"
                    : "border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                }`}
              >
                <span>우리의 소설</span>
                {(store.novelBooks?.length || 0) > 0 && (
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                    {store.novelBooks?.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setView("archive")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                view === "archive"
                  ? "border-white/[0.14] bg-white/[0.09] text-white"
                  : "border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
              }`}
            >
              <span>엔딩 도감</span>
              {store.resultArchive.length > 0 && (
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  {store.resultArchive.length}
                </span>
              )}
            </button>

            <div className="mx-1 hidden h-4 w-px bg-white/10 sm:block" />

            <button
              type="button"
              onClick={handleAuthClick}
              disabled={authLoading}
              className="inline-flex items-center justify-center rounded-lg border border-[#FEE500] bg-[#FEE500] px-3 py-1.5 text-xs font-semibold text-[#191919] transition hover:bg-[#ffed4a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEE500] disabled:cursor-wait disabled:opacity-60"
            >
              {authLoading ? "로그인 확인 중…" : signedIn ? "로그아웃" : "카카오 로그인"}
            </button>

            <button
              type="button"
              onClick={handleStartNewSeason}
              className="inline-flex items-center rounded-full border border-white/[0.12] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
              title="새 시즌을 시작합니다 (엔딩 도감 기록은 유지됩니다)"
            >
              새 시즌
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        {notice && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-[#fe8fb5]/30 bg-[#fe8fb5]/[0.08] px-4 py-3 text-xs text-pink-100">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
              aria-label="알림 닫기"
              className="shrink-0 text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        {view === "gallery" && (
          <CharacterGallery
            signedIn={signedIn}
            selectedCharacterId={store.selectedCharacterId}
            chosenPartnerId={chosenPartnerId}
            progressByCharacter={store.progressByCharacter}
            demoMode={store.demoMode}
            loadingEpisode={loadingEpisode}
            canEnterFinalChoice={canEnterFinalChoice}
            ep1CompletedCount={ep1CompletedCount}
            seasonFinalResult={seasonFinalResult}
            onSelectCharacter={(id) => {
              track("character_select", { character_id: id, cta_location: "lobby" });
              setStore((prev) => ({ ...prev, selectedCharacterId: id }));
            }}
            onStartEpisode={(id, ep) => void startEpisode(id, ep)}
            onResumeActive={handleResumeActive}
            onOpenLastCard={handleOpenLastCard}
            onEnterFinalChoice={() => setView("final")}
            onStartNewSeason={handleStartNewSeason}
          />
        )}

        {view === "final" && (
          <FinalChoiceStage
            progressByCharacter={store.progressByCharacter}
            seasonFinalResult={seasonFinalResult}
            loadingEpisode={loadingEpisode}
            onConfirmFinalChoice={handleConfirmSeasonFinal}
            onContinueWithChosen={(charId, ep) => void startEpisode(charId, ep)}
            onBackToLobby={() => setView("gallery")}
            onGoToArchive={() => setView("archive")}
            onStartNewSeason={handleStartNewSeason}
          />
        )}

        {view === "chat" && activeSession && (
          <EpisodeChat
            character={activeCharacter}
            session={activeSession}
            moodSignal={moodSignal}
            suggestedReplies={suggestedReplies}
            sending={sending}
            finalizing={finalizing}
            demoMode={store.demoMode}
            error={error}
            quotaHit={quotaHit}
            hasFinalizedCard={Boolean(activeProgress.finalizedResultCard)}
            onSendMessage={(text) => void handleSendMessage(text)}
            onFinalChoice={(wants) => void handleFinalChoice(wants)}
            onOpenResultCard={() => setShowResultModal(true)}
            onOpenRevealAgain={
              activeProgress.isRevealed
                ? () =>
                    setRevealModalEnding(
                      activeSession.endingType === "EARLY_MATCH"
                        ? "EARLY_MATCH"
                        : "NORMAL_END",
                    )
                : undefined
            }
            onBackToGallery={() => setView("gallery")}
            onSwitchToDemoMode={() => {
              setQuotaHit(false);
              setError("");
              setStore((prev) => ({ ...prev, demoMode: true }));
            }}
          />
        )}

        {view === "novel" && (
          <NovelReaderStage
            revealedCharacterIds={revealAccess?.unlockedCharacterIds ?? []}
            books={(store.novelBooks || []).filter(book => signedIn && revealAccess?.unlockedCharacterIds.includes(book.characterId))}
            activeBookId={activeNovelBookId}
            generatingBook={generatingNovel}
            generationError={novelError}
            onSelectBook={setActiveNovelBookId}
            onUpdateChapterIllustration={handleUpdateNovelIllustration}
            onBackToLobby={() => setView("gallery")}
            onStartNewSeason={handleStartNewSeason}
          />
        )}

        {view === "archive" && (
          <ResultArchive
            cards={store.resultArchive}
            progressByCharacter={store.progressByCharacter}
            chosenPartnerId={chosenPartnerId}
            canEnterFinalChoice={canEnterFinalChoice}
            onGoToGallery={() => setView("gallery")}
            onEnterFinalChoice={() => setView("final")}
            onResumeHeldEpisode={(charId, nextEp) =>
              void startEpisode(charId, nextEp)
            }
            onClearArchive={() =>
              setStore((prev) => ({ ...prev, resultArchive: [] }))
            }
          />
        )}
      </main>

      {/* Cinematic Blur-to-Clear First Reveal Overlay */}
      {revealModalEnding && revealAccess?.unlockedCharacterIds.includes(activeCharacter.id) && (
        <RevealOverlay
          character={activeCharacter}
          endingType={revealModalEnding}
          onContinueToCard={() => {
            setRevealModalEnding(null);
            setShowResultModal(true);
          }}
        />
      )}

      {/* Rival Secret DM Temptation Overlay (EP.02 Mid-Date 1-Time Switch Opportunity) */}
      {store.pendingRivalPing && view === "chat" && (
        <RivalPingOverlay
          ping={store.pendingRivalPing}
          switching={loadingEpisode}
          onAcceptSwitch={() => void handleAcceptRivalSwitch()}
          onStayWithCurrent={handleDeclineRivalPing}
        />
      )}

      {/* Secret Diary 9:16 Result Card Modal */}
      {showResultModal && activeProgress.finalizedResultCard && (
        <ResultCardModal
          card={activeProgress.finalizedResultCard}
          onRevealFace={() => void handleRevealFace()}
          revealLabel={!signedIn ? "카카오 로그인하고 얼굴 보기" : !revealAccess ? "공개 권한 확인 중" : revealAccess.freeCharacterId && !revealAccess.hasPass ? "패스로 얼굴 보기" : "얼굴 보기"}
          character={activeCharacter}
          loadingNext={loadingEpisode}
          isChosenPartner={chosenPartnerId === activeCharacter.id}
          canEnterFinalChoice={canEnterFinalChoice}
          remainingForFinalCount={remainingForFinalCount}
          onClose={handleCloseResultModal}
          onEnterNextEpisode={(nextEp) => {
            setShowResultModal(false);
            void startEpisode(activeCharacter.id, nextEp);
          }}
          onHoldAndExplore={handleHoldAndExplore}
          onEnterFinalChoice={() => {
            handleCloseResultModal();
            setView("final");
          }}
          onWriteNovel={
            activeProgress.finalizedResultCard.episode === 3 &&
            activeProgress.finalizedResultCard.endingTier !== "BAD"
              ? () =>
                  void handleGenerateNovelBook(
                    activeCharacter.id,
                    activeProgress.finalizedResultCard!,
                  )
              : undefined
          }
          onStartNewSeason={handleStartNewSeason}
          onExploreOthers={handleExploreOthers}
        />
      )}

      {/* Season 1 Pass — 로그인 + 결제 */}
      {showPassActivated && (
        <PassActivatedSheet
          partnerName={
            store.chosenPartnerId
              ? getCharacterById(store.chosenPartnerId)?.name
              : null
          }
          onClose={() => setShowPassActivated(false)}
        />
      )}

      {passModal && (
        <SeasonPassModal
          characterId={passModal.blocked?.characterId ?? store.selectedCharacterId}
          episode={passModal.blocked?.episode}
          characterName={
            passModal.blocked
              ? getCharacterById(passModal.blocked.characterId)?.name
              : undefined
          }
          onClose={() => setPassModal(null)}
          onAlreadyOwned={() => {
            const pendingFace = window.sessionStorage.getItem("ny-paid-reveal");
            if (pendingFace) {
              window.sessionStorage.removeItem("ny-paid-reveal");
              const card = rawStore.progressByCharacter[pendingFace]?.finalizedResultCard;
              if (card) void claimMatchedFace(card).then(revealed => {
                if (revealed) setRevealModalEnding(card.endingType);
              });
            }
            const blocked = passModal.blocked;
            if (blocked) {
              void startEpisode(
                blocked.characterId,
                blocked.episode,
                blocked.options,
              );
            }
          }}
        />
      )}
    </div>
  );
}
