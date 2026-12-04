/**
 * 저장된 기억 요약(memorySummary)을 화면용 웹소설 톤 문장으로 바꾼다.
 * - "[1화]" 표시와 "/" 구분자를 없앤다.
 * - 예전 AI가 남긴 보고서체 문장("유저가 …", "…을 보임.", "…태도를 보였다.")은
 *   규칙에 따라 "…라고 했다." 같은 과거형 지문으로 다듬는다.
 *   (저장된 원문은 그대로 두므로, 다음 화 대사 생성에는 원문이 쓰인다)
 */

/** 마지막 글자 받침 유무로 조사 선택 (한글이 아니면 받침 없음으로 본다) */
function josa(word: string, batchim: string, noBatchim: string): string {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (code < 0 || code > 11171) return noBatchim;
  return code % 28 === 0 ? noBatchim : batchim;
}

/** 순서대로 처음 맞는 규칙 하나만 적용한다 */
const RULES: Array<[RegExp, (...m: string[]) => string]> = [
  // "~에 대해 호기심(과 적극적인 태도)를 보임" → "~ 이야기가 나오자 목소리가 들떴다"
  [
    /^(.+?)에\s*대해\s*(?:큰\s*)?(?:호기심|관심)\S*\s*.*?(?:보임|보였다|가짐|가졌다|있음)$/,
    (_, topic) => `${topic} 이야기가 나오자 목소리가 들떴다`,
  ],
  // "~겠다는 (적극적인) 태도를 보였다" → "~겠다고, 망설임 없이 말했다"
  [
    /^(.+?겠다)는\s*(?:\S+\s*)?(?:태도|의지|마음)[을를]\s*(?:보임|보였다|드러냄|드러냈다)$/,
    (_, said) => `${said}고, 망설임 없이 말했다`,
  ],
  // "\"…\"라고 솔직하게 공유함" → "\"…\" 하고, 숨기지 않고 말해 주었다"
  [
    /^(.+?)(?:이)?라고\s*(?:솔직하게\s*)?(?:공유함|말함|이야기함)$/,
    (_, quote) => `${quote} 하고, 숨기지 않고 말해 주었다`,
  ],
  // "~을 좋아함" → "~을 좋아한다고 했다"
  [/^(.+?)\s*(?:좋아함|좋아했다)$/, (_, what) => `${what} 좋아한다고 했다`],
  // "~을 중요하게 여김" → "~이 제일 중요하다고 했다"
  [
    /^(.+?)\s*(?:포인트)?[을를]\s*중요하게\s*(?:여김|생각함)$/,
    (_, what) => `${what}${josa(what, "이", "가")} 제일 중요하다고 했다`,
  ],
  // "~하는 편임" → "~하는 편이라고 했다"
  [/^(.+?\s?편)임$/, (_, what) => `${what}이라고 했다`],
  // "~한 성향/모습/태도를 가짐·보임" → "~한 성향이었다"
  [
    /^(.+?(?:성향|모습|태도|타입|스타일))[을를]?\s*(?:가짐|가졌다|보임|보였다)$/,
    (_, what) => `${what}${josa(what, "이었다", "였다")}`,
  ],
];

/** 위 규칙에 안 걸린 보고서체 어미를 과거형으로 */
const ENDINGS: Array<[RegExp, string]> = [
  [/보임$/, "보였다"],
  [/가짐$/, "가졌다"],
  [/있음$/, "있었다"],
  [/없음$/, "없었다"],
  [/여김$/, "여겼다"],
  [/됨$/, "됐다"],
  [/함$/, "했다"],
];

function toNovelSentence(raw: string): string {
  let s = raw
    .replace(/[.。]+$/, "")
    .replace(/^(?:유저|사용자)(?:가|는|의)\s*/, "")
    .replace(/(?:유저|사용자)(?:가|는)\s*/g, "")
    .replace(/(?:유저|사용자)의\s*/g, "")
    .replace(/블라인드\s*종료\s*후/g, "블라인드가 끝나면")
    .replace(/^(.+?)\s*취향을\s*좋아함$/, (_, w: string) => `${w}${josa(w, "을", "를")} 좋아함`)
    .trim();
  if (!s) return "";

  const rule = RULES.find(([re]) => re.test(s));
  if (rule) {
    const m = s.match(rule[0])!;
    s = rule[1](...m);
  } else {
    const ending = ENDINGS.find(([re]) => re.test(s));
    if (ending) s = s.replace(ending[0], ending[1]);
    else if (!/(다|요|…|["”'])$/.test(s)) s = `${s}${josa(s, "이었다", "였다")}`;
  }
  return /[.!?…"”]$/.test(s) ? s : `${s}.`;
}

export function toNovelMemory(summary: string | null | undefined): string {
  if (!summary) return "";
  return summary
    .replace(/\[\d+화\]\s*/g, "\n")
    .split(/\s*\/\s*|\n+|(?<=[.!?。])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(toNovelSentence)
    .filter(Boolean)
    .join(" ");
}
