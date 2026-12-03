import type { DatingStoreState, ResultCard } from "./types";

export interface RevealAccess {
  userId: string;
  freeCharacterId: string | null;
  unlockedCharacterIds: string[];
  hasPass: boolean;
}

/** Visibility is derived from the current account; raw local progress is never erased. */
export function visibleDatingStore(raw: DatingStoreState, access: RevealAccess | null): DatingStoreState {
  const visible = (id: string) => Boolean(access?.unlockedCharacterIds.includes(id));
  const card = (value: ResultCard | null) => value ? { ...value, isCharacterRevealed: visible(value.characterId) } : null;
  return {
    ...raw,
    progressByCharacter: Object.fromEntries(Object.entries(raw.progressByCharacter).map(([id, progress]) => [id, {
      ...progress,
      isRevealed: visible(id),
      activeSession: progress.activeSession ? { ...progress.activeSession, isCharacterRevealed: visible(id) } : null,
      pendingResultCard: card(progress.pendingResultCard),
      finalizedResultCard: card(progress.finalizedResultCard),
    }])),
    resultArchive: raw.resultArchive.map(value => card(value)!),
    seasonFinalResult: raw.seasonFinalResult ? {
      ...raw.seasonFinalResult,
      resultCard: card(raw.seasonFinalResult.resultCard),
      unchosenReactions: raw.seasonFinalResult.unchosenReactions.map(value => ({ ...value, wasRevealed: visible(value.characterId) })),
    } : null,
  };
}
