import { DATING_CHARACTERS, getCharacterById, getEpisodeScenario } from "./characters";
import {
  INITIAL_AFFINITY,
  type CharacterProgress,
  type DatingSession,
  type DatingStoreState,
  type EpisodeNumber,
  type ResultCard,
} from "./types";

const LEGACY_STORAGE_KEYS = ["next-is-you.dating.v2", "next-is-you.dating.v3"];
const STORAGE_KEY = "next-is-you.dating.v4";

export function clearDatingStore(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    for (const key of LEGACY_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function createInitialProgress(characterId: string): CharacterProgress {
  return {
    characterId,
    isRevealed: false,
    unlockedHiddenEnding: false,
    unlockedEpisode: 1,
    completedEpisodes: [],
    isFinalCouple: false,
    isOnHold: false,
    isEnded: false,
    carriedAffinity: INITIAL_AFFINITY,
    memorySummary: "",
    episodeLogs: {},
    switchedFromName: null,
    activeSession: null,
    timeLeapSnapshot: null,
    pendingResultCard: null,
    finalizedResultCard: null,
  };
}

export function createInitialDatingStore(): DatingStoreState {
  const progressByCharacter: Record<string, CharacterProgress> = {};
  for (const char of DATING_CHARACTERS) {
    progressByCharacter[char.id] = createInitialProgress(char.id);
  }
  return {
    legacyRevealIds: [],
    version: 2,
    selectedCharacterId: DATING_CHARACTERS[0].id,
    chosenPartnerId: null,
    hasSwitchedPartner: false,
    rivalPingTriggered: false,
    pendingRivalPing: null,
    demoMode: false,
    progressByCharacter,
    resultArchive: [],
    novelBooks: [],
    seasonFinalResult: null,
  };
}

export function createEpisodeSession(params: {
  characterId: string;
  episode: EpisodeNumber;
  openingText: string;
  carriedAffinity?: number;
  memorySummary?: string;
  isCharacterRevealed?: boolean;
}): DatingSession {
  const {
    characterId,
    episode,
    openingText,
    carriedAffinity,
    memorySummary,
    isCharacterRevealed,
  } = params;

  const baseAffinity =
    episode === 1
      ? INITIAL_AFFINITY
      : Math.max(
          episode === 2 ? 58 : 70,
          Math.min(82, Math.round(carriedAffinity ?? INITIAL_AFFINITY)),
        );

  return {
    characterId,
    episode,
    turn: 0,
    affinity: baseAffinity,
    memorySummary: episode === 1 ? "" : memorySummary || "",
    warningCount: 0,
    isForcedExit: false,
    isCharacterRevealed: episode > 1 ? true : Boolean(isCharacterRevealed),
    endingType: null,
    history: [{ role: "model", text: openingText }],
  };
}

export function loadDatingStore(): DatingStoreState {
  const fallback = createInitialDatingStore();
  if (typeof window === "undefined") return fallback;
  try {
    for (const oldKey of LEGACY_STORAGE_KEYS) {
      window.localStorage.removeItem(oldKey);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DatingStoreState>;
    if (parsed.version !== 2 || typeof parsed.progressByCharacter !== "object") {
      return fallback;
    }
    const mergedProgress: Record<string, CharacterProgress> = {
      ...fallback.progressByCharacter,
    };
    for (const char of DATING_CHARACTERS) {
      const saved = parsed.progressByCharacter?.[char.id];
      if (saved) {
        const inferredEnded = Boolean(
          saved.isEnded ||
            saved.isFinalCouple ||
            (saved.finalizedResultCard && !saved.finalizedResultCard.matched),
        );
        mergedProgress[char.id] = {
          ...createInitialProgress(char.id),
          ...saved,
          characterId: char.id,
          isEnded: inferredEnded,
          isOnHold: inferredEnded ? false : Boolean(saved.isOnHold),
        };
      }
    }
    const selectedId =
      parsed.selectedCharacterId && getCharacterById(parsed.selectedCharacterId)
        ? parsed.selectedCharacterId
        : fallback.selectedCharacterId;

    return {
      legacyRevealIds: parsed.legacyRevealIds ?? DATING_CHARACTERS.filter(c => mergedProgress[c.id]?.isRevealed || parsed.resultArchive?.some(card => card.characterId === c.id && (card.isCharacterRevealed || card.matched))).map(c => c.id),
      legacyRevealOwnerId: parsed.legacyRevealOwnerId,
      version: 2,
      selectedCharacterId: selectedId,
      chosenPartnerId:
        parsed.chosenPartnerId && getCharacterById(parsed.chosenPartnerId)
          ? parsed.chosenPartnerId
          : null,
      hasSwitchedPartner: Boolean(parsed.hasSwitchedPartner),
      rivalPingTriggered: Boolean(parsed.rivalPingTriggered),
      pendingRivalPing: parsed.pendingRivalPing ?? null,
      demoMode: Boolean(parsed.demoMode),
      progressByCharacter: mergedProgress,
      resultArchive: Array.isArray(parsed.resultArchive)
        ? (parsed.resultArchive as ResultCard[]).slice(0, 60)
        : [],
      novelBooks: Array.isArray(parsed.novelBooks)
        ? parsed.novelBooks.slice(0, 20)
        : [],
      seasonFinalResult: parsed.seasonFinalResult ?? null,
    };
  } catch {
    return fallback;
  }
}

export function saveDatingStore(state: DatingStoreState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // If embedded novel illustration data URLs exceed localStorage quota, persist text books without raw base64 images
    try {
      const compact: DatingStoreState = {
        ...state,
        novelBooks: (state.novelBooks || []).map((book) => ({
          ...book,
          chapters: book.chapters.map((ch) => ({
            ...ch,
            illustrationUrl: ch.illustrationUrl?.startsWith("data:")
              ? null
              : ch.illustrationUrl,
          })),
        })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}

export function startNewSeason(state: DatingStoreState): DatingStoreState {
  const progressByCharacter: Record<string, CharacterProgress> = {};
  for (const char of DATING_CHARACTERS) {
    progressByCharacter[char.id] = createInitialProgress(char.id);
  }
  return {
    ...state,
    selectedCharacterId: DATING_CHARACTERS[0].id,
    chosenPartnerId: null,
    hasSwitchedPartner: false,
    rivalPingTriggered: false,
    pendingRivalPing: null,
    progressByCharacter,
    // Preserve collected result cards & novel books across seasons!
    resultArchive: state.resultArchive,
    novelBooks: state.novelBooks || [],
    seasonFinalResult: null,
  };
}

export function resetCharacterProgress(
  state: DatingStoreState,
  characterId: string,
): DatingStoreState {
  return {
    ...state,
    progressByCharacter: {
      ...state.progressByCharacter,
      [characterId]: createInitialProgress(characterId),
    },
  };
}

export function getDefaultOpeningFor(
  characterId: string,
  episode: EpisodeNumber,
): string {
  const character = getCharacterById(characterId) || DATING_CHARACTERS[0];
  return getEpisodeScenario(character, episode).defaultOpening;
}
