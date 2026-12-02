import {
  EARLY_MATCH_BONUS_OVER_PASS,
  EARLY_MATCH_MAX_TURN,
  EARLY_MATCH_MIN_TURN,
  FORCED_EXIT_DELTA,
  MAX_AFFINITY,
  MAX_AFFINITY_DELTA,
  MAX_FORCED_EXIT_THOUGHT_LENGTH,
  MAX_INNER_THOUGHT_LENGTH,
  MILD_BOUNDARY_DELTA,
  MIN_AFFINITY,
  NORMAL_MIN_AFFINITY_DELTA,
  type BoundaryLevel,
  type EpisodeNumber,
  type MoodSignal,
} from "./types";

export function getEarlyMatchThreshold(passScore: number): number {
  return Math.min(95, passScore + EARLY_MATCH_BONUS_OVER_PASS);
}

export function isEligibleForEarlyMatch(
  nextTurn: number,
  affinity: number,
  passScore: number,
): boolean {
  return (
    nextTurn >= EARLY_MATCH_MIN_TURN &&
    nextTurn <= EARLY_MATCH_MAX_TURN &&
    affinity >= getEarlyMatchThreshold(passScore)
  );
}

export function clampAffinityDelta(
  delta: number,
  boundaryLevel: BoundaryLevel = "none",
): number {
  if (boundaryLevel === "forced_exit") return FORCED_EXIT_DELTA;
  if (!Number.isFinite(delta)) {
    return boundaryLevel === "warning" ? MILD_BOUNDARY_DELTA : 0;
  }
  const rounded = Math.round(delta);
  if (boundaryLevel === "warning") {
    return Math.min(MILD_BOUNDARY_DELTA, Math.max(-35, rounded));
  }
  return Math.max(
    NORMAL_MIN_AFFINITY_DELTA,
    Math.min(MAX_AFFINITY_DELTA, rounded),
  );
}

export function applyAffinity(
  current: number,
  delta: number,
  boundaryLevel: BoundaryLevel = "none",
): number {
  const safeCurrent = Number.isFinite(current) ? current : 50;
  const clampedDelta = clampAffinityDelta(delta, boundaryLevel);
  return Math.max(
    MIN_AFFINITY,
    Math.min(MAX_AFFINITY, Math.round(safeCurrent + clampedDelta)),
  );
}

const EMOJI_STRIP_REGEX =
  /[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]/gu;

export function stripEmojis(text: string): string {
  return text.replace(EMOJI_STRIP_REGEX, "").replace(/\s{2,}/g, " ").trim();
}

export function clampInnerThought(
  text: string,
  maxLength: number = MAX_INNER_THOUGHT_LENGTH,
): string {
  const cleaned = stripEmojis(
    text.replace(/["'“”‘’\r\n]+/g, " ").replace(/\s+/g, " "),
  );
  if (!cleaned) {
    return maxLength <= MAX_FORCED_EXIT_THOUGHT_LENGTH
      ? "예의가 없어 자리를 끝냈다."
      : "다음에도 꼭 다시 보고 싶다.";
  }
  const chars = Array.from(cleaned);
  if (chars.length <= maxLength) return cleaned;
  return chars.slice(0, maxLength).join("").trim();
}

export function computeMoodSignal(
  affinity: number,
  passScore: number,
  delta: number,
): MoodSignal {
  if (affinity < 40 || delta <= -8) return "cool";
  if (affinity >= passScore + 15) return "deep";
  if (affinity >= passScore) return "flutter";
  if (affinity >= passScore - 10 || delta >= 6) return "warm";
  return "neutral";
}

export const MOOD_SIGNAL_META: Record<
  MoodSignal,
  { label: string; sublabel: string; dotClass: string; auraClass: string }
> = {
  cool: {
    label: "조심스러운 거리감",
    sublabel: "분위기가 살짝 차가워졌어요. 진솔하고 예의 있게 다가가 보세요",
    dotClass: "bg-slate-400",
    auraClass: "border-slate-400/25 bg-slate-500/10 text-slate-200",
  },
  neutral: {
    label: "블라인드 첫 탐색",
    sublabel: "목소리 톤과 호흡으로 서로를 알아가는 중이에요",
    dotClass: "bg-amber-300",
    auraClass: "border-amber-300/25 bg-amber-400/10 text-amber-100",
  },
  warm: {
    label: "편안한 티키타카",
    sublabel: "상대의 말투와 분위기가 한결 부드러워지고 있어요",
    dotClass: "bg-rose-300",
    auraClass: "border-rose-300/30 bg-rose-400/10 text-rose-100",
  },
  flutter: {
    label: "미묘한 썸 기류",
    sublabel: "목소리에 분명한 설렘과 호감이 실리기 시작했어요",
    dotClass: "bg-pink-400",
    auraClass: "border-pink-400/35 bg-pink-500/15 text-pink-100",
  },
  deep: {
    label: "확신이 짙어지는 순간",
    sublabel: "상대가 먼저 다음 만남을 떠올릴 만큼 마음이 크게 기울었어요",
    dotClass: "bg-rose-400",
    auraClass: "border-rose-400/45 bg-rose-500/20 text-rose-50",
  },
};

export interface ParsedReplySegment {
  type: "action" | "dialogue";
  text: string;
}

export function parseDatingReply(reply: string): ParsedReplySegment[] {
  const sanitized = stripEmojis(reply);
  const segments: ParsedReplySegment[] = [];
  const regex = /\(([^()]{2,120})\)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(sanitized)) !== null) {
    const before = sanitized.slice(lastIndex, match.index).trim();
    if (before) segments.push({ type: "dialogue", text: before });
    const actionText = match[1].trim();
    if (actionText) segments.push({ type: "action", text: actionText });
    lastIndex = match.index + match[0].length;
  }

  const tail = sanitized.slice(lastIndex).trim();
  if (tail) segments.push({ type: "dialogue", text: tail });
  if (segments.length === 0 && sanitized.trim()) {
    segments.push({ type: "dialogue", text: sanitized.trim() });
  }
  return segments;
}

/**
 * FR-05 & v2.0 Section 7.2: Keep compressed memory concise (1~2 sentences per episode)
 * to save 60~70% tokens on subsequent episodes while preserving anchor clues.
 */
export function compressMemorySummary(
  existingSummary: string,
  extractedMemory: string | undefined,
  episode: EpisodeNumber,
): string {
  const cleanExisting = existingSummary.trim();
  const cleanNew = (extractedMemory || "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleanNew || /^(없음|없음\.|none|null|-)$/i.test(cleanNew)) {
    return cleanExisting;
  }

  const normalizedNew = cleanNew.startsWith(`[${episode}화]`)
    ? cleanNew
    : `[${episode}화] ${cleanNew}`;

  const existingEntries = cleanExisting
    ? cleanExisting
        .split(/(?=\[\d+화\])|\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const newBody = normalizedNew.replace(/^\[\d+화\]\s*/, "");
  if (existingEntries.some((entry) => entry.includes(newBody))) {
    return existingEntries.slice(-3).join(" ");
  }

  const sameEpIdx = existingEntries.findIndex((entry) =>
    entry.startsWith(`[${episode}화]`),
  );

  if (sameEpIdx >= 0) {
    const prev = existingEntries[sameEpIdx];
    const prevBody = prev.replace(/^\[\d+화\]\s*/, "");
    const parts = prevBody
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.some((p) => p.includes(newBody) || newBody.includes(p))) {
      const nextParts =
        parts.length >= 2 ? [parts[0], newBody] : [...parts, newBody];
      let combined = `[${episode}화] ${nextParts.join(" / ")}`;
      if (combined.length > 150) {
        combined = `[${episode}화] ${parts[0]}`;
      }
      existingEntries[sameEpIdx] = combined;
    }
  } else {
    existingEntries.push(normalizedNew);
  }

  const trimmed = existingEntries.slice(-3);
  let joined = trimmed.join(" ");
  if (joined.length > 340) {
    joined = `${joined.slice(0, 337).trim()}...`;
  }
  return joined;
}

export function extractShortClueLabel(memorySummary: string): string {
  const cleaned = memorySummary
    .replace(/\[\d+화\]\s*/g, "")
    .split(/[.!?\n/]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (cleaned.length === 0) return "";

  const text = cleaned.join(" ");
  const specificPatterns = [
    /(따뜻한\s*말차라떼|아이스\s*말차라떼|말차라떼|아이스\s*아메리카노|아메리카노|바닐라라떼|카페라떼|라떼|밀크티|얼그레이|허브티|에이드|레몬에이드|와인|화이트\s*와인|레드\s*와인|하이볼|칵테일|위스키|디카페인|드립\s*커피|콜드브루)/,
    /(산책|전시회|전시|카페\s*투어|독서|영화|재즈|LP|음악|요리|사진|여행|러닝|필라테스|베이킹|드라이브|고양이|강아지)/,
  ];
  for (const pat of specificPatterns) {
    const m = text.match(pat);
    if (m?.[1]) return m[1].trim();
  }

  const first = cleaned[0];
  return first.length > 26 ? `${first.slice(0, 24).trim()}…` : first;
}

export function countMemoryClues(memorySummary: string): number {
  const clean = memorySummary.trim();
  if (!clean) return 0;
  const entries = clean
    .split(/(?=\[\d+화\])|\n+/)
    .map((s) => s.replace(/^\[\d+화\]\s*/, "").trim())
    .filter(Boolean);
  let count = 0;
  for (const entry of entries) {
    const parts = entry
      .split(/\s*\/\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    count += Math.max(1, parts.length);
  }
  return count;
}
