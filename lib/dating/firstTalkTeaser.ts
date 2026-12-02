import type { ResultCard } from "./types";

export const FIRST_TALK_TEASER_NOTE = "2화에서 이어집니다";

export interface FirstTalkTeaser {
  /** true면 앞부분만 보여주고 뒷부분은 가린다 */
  locked: boolean;
  visible: string;
  hidden: string;
}

/**
 * 1화 매칭 성공 카드의 "그날 밤 첫 톡"은 앞부분만 공개해 2화로의 궁금증을 남긴다.
 * 매칭 실패·친구 엔딩처럼 이야기가 이어지지 않는 경우와 2화 이후 카드는 전문을 보여준다.
 */
export function getFirstTalkTeaser(card: ResultCard): FirstTalkTeaser | null {
  const text = card.epilogue?.afterHoursText?.trim();
  if (!text) return null;

  if (card.episode !== 1 || !card.matched) {
    return { locked: false, visible: text, hidden: "" };
  }

  // 전체의 약 40% 지점에서, 가능하면 공백 기준으로 자른다.
  const target = Math.max(8, Math.floor(text.length * 0.4));
  const spaceIdx = text.lastIndexOf(" ", target);
  const cut = spaceIdx >= 6 ? spaceIdx : target;

  return {
    locked: true,
    visible: text.slice(0, cut).trimEnd(),
    hidden: text.slice(cut).trimStart(),
  };
}

/** 공유 텍스트·이미지처럼 가림 효과를 쓸 수 없는 곳에서 쓰는 한 줄 버전 */
export function getFirstTalkPlainText(card: ResultCard): string {
  const teaser = getFirstTalkTeaser(card);
  if (!teaser) return "";
  return teaser.locked
    ? `${teaser.visible}… (${FIRST_TALK_TEASER_NOTE})`
    : teaser.visible;
}
