import { extractShortClueLabel } from "./engine";
import type {
  DatingCharacter,
  DatingHistoryItem,
  DatingNovelBook,
  EndingTier,
  EpisodeNumber,
} from "./types";

export interface DatingNovelInput {
  character: DatingCharacter;
  endingTier: EndingTier;
  endingTitle: string;
  memorySummary: string;
  episodeLogs: Partial<Record<EpisodeNumber, DatingHistoryItem[]>>;
  hadSwitchTwist?: boolean;
  switchedFromName?: string | null;
}

function formatEpisodeTranscript(
  characterName: string,
  episode: EpisodeNumber,
  items?: DatingHistoryItem[],
): string {
  if (!items || items.length === 0) {
    return `[${episode}화 대화 기록 없음 — 에피소드 시나리오 분위기만 자연스럽게 반영]`;
  }
  return items
    .slice(0, 14)
    .map((item) => {
      const speaker = item.role === "user" ? "나(유저)" : characterName;
      const thought = item.turnThought
        ? ` [당시 속마음: ${item.turnThought}]`
        : "";
      return `${speaker}: ${item.text}${thought}`;
    })
    .join("\n");
}

export function buildDatingNovelPrompt(input: DatingNovelInput): string {
  const {
    character,
    endingTier,
    endingTitle,
    memorySummary,
    episodeLogs,
    hadSwitchTwist = false,
    switchedFromName,
  } = input;

  const ep1 = character.episodes[0];
  const ep2 = character.episodes[1];
  const ep3 = character.episodes[2];

  const switchSection = hadSwitchTwist
    ? `\n[핵심 서사 반전 — 2화 환승(갈아타기) 서사]
- 원래 주인공은 ${switchedFromName || "다른 인연"}과 2화 데이트 중이었으나, ${character.name}이(가) 용기 내어 보낸 비밀 메시지에 마음이 흔들려 직접 ${character.name}에게 달려와 갈아탔습니다!
- 2장과 외전(4장)에서 이 드라마틱한 '갈아타기' 순간과 ${character.name}의 벅찬 설렘·안도감을 반드시 핵심 장면으로 살려주세요.`
    : "";

  const secretSection =
    endingTier === "SECRET" && character.secretEnding
      ? `\n[시크릿 엔딩 스페셜 장면]
- 엔딩명: 「${character.secretEnding.title}」
- 핵심 장면: ${character.secretEnding.epilogueSceneCue}
- 3장 클라이맥스에 이 장면을 감동적이고 영화처럼 확장해 넣어주세요.`
      : "";

  return `당신은 카카오페이지·네이버시리즈 베스트셀러 현대 로맨스 웹소설 작가입니다.
블라인드 소개팅 「다음은 너」에서 유저와 남자 주인공 "${character.name}"(${character.age}세 남성 · ${character.job}, ${character.mbti})가 실제로 나눈 1~3화 대화를 바탕으로, 두 사람만의 완결 단편 로맨스 웹소설 1권(총 4챕터)을 집필하세요.

[남자 주인공 프로필]
- 이름/나이/직업: ${character.name} (${character.age}세, ${character.job}, ${character.mbti})
- 성격·매력: ${character.personalityDetail}
- 플러팅·말투 결: ${character.flirtingStyle || character.speechRule}
- 1~3화 누적 기억 단서: ${memorySummary.trim() || "(대화 속 자연스러운 취향과 분위기)"}
- 최종 엔딩: [${endingTier}] 「${endingTitle}」${switchSection}${secretSection}

[실제 플레이 대화 로그 — 반드시 핵심 대사·디테일을 소설 속 대사와 묘사로 자연스럽게 녹여낼 것!]
### 1화 (${ep1.title} · ${ep1.location})
${formatEpisodeTranscript(character.name, 1, episodeLogs[1])}

### 2화 (${ep2.title} · ${ep2.location})
${formatEpisodeTranscript(character.name, 2, episodeLogs[2])}

### 3화 (${ep3.title} · ${ep3.location})
${formatEpisodeTranscript(character.name, 3, episodeLogs[3])}

[집필 구성 — 반드시 정확히 4개의 챕터를 JSON으로 작성]
1. **1장 (tag: "1장 · 블라인드", pov: "third")**: 얼굴을 가린 채 파티션 너머로 처음 목소리를 들었던 1화의 설렘과 티키타카. 실제 1화 대화의 인상적인 대사 1~2개를 자연스럽게 살릴 것. (문단 4~5개)
2. **2장 (tag: "${hadSwitchTwist ? "2장 · 흔들린 밤" : "2장 · 대면 공개"}", pov: "third")**: 블라인드가 걷히고 처음 마주 본 2화 대면 데이트의 공기, 시선, 1화 기억을 챙겨온 감동${hadSwitchTwist ? ", 그리고 비밀 메시지를 받고 그에게 달려온 극적인 갈아타기의 순간" : ""}. (문단 4~5개)
3. **3장 (tag: "3장 · 다음은 너", pov: "third")**: 3화 클라이맥스 고백과 [${endingTier}] 「${endingTitle}」 결말의 진한 여운. (문단 4~5개)
4. **4장 [BONUS 외전] (tag: "외전 · ${character.name}의 시점", pov: "male_lead")**: **반드시 남자 주인공 "${character.name}"의 1인칭 시점("나")**으로 작성! 1화 블라인드 때부터 3화 고백까지, 유저는 몰랐던 그의 진짜 속마음·긴장·질투·귀 끝이 빨개졌던 순간을 진솔하고 심장 뛰게 풀어내는 보너스 외전! (문단 4~5개)

[문체 & 품질 규칙]
- 한국 현대 로맨스 웹소설의 세련되고 몰입감 높은 문장(감각적 묘사 + 살아 있는 대화 따옴표 “...” 교차).
- 유저의 이름은 임의로 지어내지 말고, 3인칭에서는 "당신" 또는 자연스러운 2인칭/시점 서술로, 남주 1인칭 외전에서는 "그 사람" 또는 "당신"으로 몰입감 있게 지칭하세요.
- \`quoteHighlight\`: 각 챕터에서 가장 심장 뛰는 명대사 1줄.
- \`illustrationPrompt\`: 각 챕터의 결정적 장면을 **영문**으로 구체적 묘사 (한국 현대 로맨스 웹툰 세미 리얼리스틱 화풍, 배경·조명·남주 표정·포즈 중심, 텍스트/말풍선 금지).
- \`illustrationCaption\`: 한국어 화보 캡션 한 줄 (예: "빗소리 너머로 닿은 첫 번째 온기").
- 반드시 지정된 JSON 스키마로만 응답하세요.`;
}

export function buildDatingIllustrationPrompt(
  character: DatingCharacter,
  scenePrompt: string,
): string {
  const visualAnchor =
    character.id === "seojun_01"
      ? "29-year-old Korean male architect, tousled dark black hair, thin silver rectangular glasses, crisp white dress shirt with rolled-up sleeves and charcoal vest or neat knitwear, warm soft hazel-brown eyes"
      : character.id === "siwoo_02"
        ? "25-year-old Korean male film photographer, fluffy messy silver-white hair with parted bangs, striking sharp cyan-turquoise eyes, oversized sky-blue shirt over cream tee, subtle sly charming expression"
        : "31-year-old Korean male wine bar owner-chef, sleek parted black hair, sharp alluring dark eyes, open-collar dark slate-navy dress shirt with rolled sleeves, calm mature aura";

  return [
    "Korean modern romance webtoon semi-realistic editorial illustration, high-detail digital painting, cinematic romantic lighting, soft depth of field.",
    "STRICT CHARACTER CONSISTENCY: Keep the EXACT same male character face, hairstyle, eye color, and mature handsome proportions from the provided reference portrait.",
    `Character anchor: ${visualAnchor}.`,
    `Scene to depict: ${scenePrompt.trim()}.`,
    "No text, no speech bubbles, no watermarks, no chibi or cute mascot proportions, refined Korean romance manhwa cover art quality.",
  ].join(" ");
}

function pickUserQuote(items?: DatingHistoryItem[]): string {
  const userLine = items?.find(
    (m) => m.role === "user" && m.text.trim().length >= 8,
  );
  return userLine ? userLine.text.trim().slice(0, 52) : "";
}

function pickModelQuote(items?: DatingHistoryItem[]): string {
  const modelLine = items
    ?.slice()
    .reverse()
    .find((m) => m.role === "model" && m.text.trim().length >= 12);
  if (!modelLine) return "";
  return modelLine.text
    .replace(/\([^()]{2,120}\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 72);
}

export function buildDemoDatingNovelBook(
  input: DatingNovelInput,
): DatingNovelBook {
  const {
    character,
    endingTier,
    endingTitle,
    memorySummary,
    episodeLogs,
    hadSwitchTwist = false,
    switchedFromName,
  } = input;

  const clue = extractShortClueLabel(memorySummary);
  const ep1 = character.episodes[0];
  const ep2 = character.episodes[1];
  const ep3 = character.episodes[2];
  const ep1UserQuote = pickUserQuote(episodeLogs[1]);
  const ep2ModelQuote = pickModelQuote(episodeLogs[2]);
  const ep3ModelQuote = pickModelQuote(episodeLogs[3]);

  const bookTitle =
    character.id === "seojun_01"
      ? endingTier === "SECRET"
        ? "당신의 취향으로 그린 도면"
        : "빗소리 너머, 다음은 너"
      : character.id === "siwoo_02"
        ? endingTier === "SECRET"
          ? "마지막 필름 한 컷의 고백"
          : "여름 햇살, 프레임 안의 너"
        : endingTier === "SECRET"
          ? "마감 후, 단둘만의 빈티지"
          : "와인의 온도, 당신의 밤";

  const ch2Tag = hadSwitchTwist ? "2장 · 흔들린 밤" : "2장 · 대면 공개";
  const ch2Title = hadSwitchTwist
    ? `${switchedFromName || "그 자리"}를 뒤로하고 달려온 밤`
    : ep2.title;

  const ch2Paragraphs = hadSwitchTwist
    ? [
        `어두운 밤공기 사이로 휴대전화 화면이 조용히 빛났다. ${switchedFromName || "다른 사람"}과 마주 앉아 있던 그 순간, 이미 끝난 줄 알았던 ${character.name}의 이름이 화면 위에 떠올랐다.`,
        `“혹시 마음이 조금이라도 흔들리면, 지금 저한테 와주실 수 있어요?” 짧은 문장 하나가 단단히 닫아둔 마음을 단번에 흔들어 놓았다.`,
        `${ep2.location}에 도착했을 때, ${character.name}은(는) 정말로 그 자리에 서 있었다. 놀람과 안도가 뒤섞인 눈빛이 당신을 붙잡았다.${clue ? ` 그의 손에는 1화 때 지나가듯 말했던 ${clue}이(가) 조심스레 들려 있었다.` : ""}`,
        ep2ModelQuote
          ? `“${ep2ModelQuote}”`
          : `“진짜 와주신 거예요? 솔직히 안 오실까 봐 내내 심장이 내려앉는 줄 알았어요.”`,
        `돌아갈 수 없는 선택이었지만, 마주 선 그 순간만큼은 단 한 치의 후회도 남지 않았다.`,
      ]
    : [
        `파티션이 사라진 자리에는 상상했던 것보다 훨씬 선명한 공기가 흐르고 있었다. ${ep2.location}의 ${ep2.timeAndWeather} 아래, ${character.name}이(가) 먼저 시선을 맞추며 웃었다.`,
        clue
          ? `놀랍게도 그는 1화 블라인드 대화에서 스치듯 흘린 ‘${clue}’ 이야기를 정확히 기억하고 있었다. 사소한 말 한마디를 허투루 넘기지 않는 다정함이 가슴 한쪽을 천천히 데웠다.`
          : `목소리로만 짐작했던 분위기가 눈앞에서 현실이 되자, 말끝마다 묘한 설렘이 번졌다.`,
        ep2ModelQuote
          ? `“${ep2ModelQuote}”`
          : `“드디어 가림막 없이 보네요. 목소리보다 실제로 마주 앉은 지금이 훨씬 더 떨려요.”`,
        `어색함이 녹아내린 자리에 두 사람만의 리듬이 쌓였고, 헤어질 무렵엔 이미 다음 약속이 당연하게 기다려지고 있었다.`,
      ];

  const malePovParagraphs =
    character.id === "siwoo_02"
      ? [
          `솔직히 말하면, 처음 빈 셔터를 눌렀을 때부터 좀 망했다 싶었다. 원래 누구 앞에서도 여유 잃는 타입이 아닌데, 가림막 너머로 들려온 웃음소리 하나에 손끝이 괜히 바빠졌으니까.`,
          `${clue ? `‘${clue}’ 얘기를 꺼낼 때 목소리 톤이 너무 좋아서, 속으로 몇 번이나 되뇌었다.` : "티키타카가 이렇게 안 밀리는 사람은 진짜 오랜만이었다."} 겉으로는 능청스럽게 장난만 치는 척했지만, 사실 귀 끝이 뜨거워지는 걸 숨기느라 혼났다.`,
          hadSwitchTwist
            ? `선택받지 못했을 때 그냥 쿨하게 넘기려 했는데, 도저히 안 되더라. 반칙인 줄 알면서도 메시지를 보냈고, 정말로 내 앞에 나타나 줬을 때 심장이 멎는 줄 알았다.`
            : `2화에서 처음 얼굴을 마주했을 때, 카메라 안 들고 온 걸 진심으로 후회했다. 그 순간의 표정은 평생 인화해서 간직하고 싶을 만큼 선명했으니까.`,
          `이제 장난은 끝이다. 내 프레임에 다른 사람을 담을 생각은 처음부터 없었으니까. 앞으로도 계속, 내 옆에 있어 줬으면 좋겠다.`,
        ]
      : character.id === "taeo_03"
        ? [
            `손님을 받기 전 비워둔 가게는 늘 고요했지만, 그날따라 얼음 부딪히는 소리마저 크게 들렸다. 블라인드 너머에서 들려온 첫마디부터 이상하게 신경이 쓰였다.`,
            `나는 원래 쉽게 마음을 내주는 편이 아니다. 그런데 당신이 말을 건넬 때마다 무심한 척하던 내 호흡이 자꾸 흐트러졌다.${clue ? ` ‘${clue}’ 취향을 기억해 두고 주방에서 따로 챙길 때, 나 스스로도 좀 놀랐다.` : ""}`,
            hadSwitchTwist
              ? `선택이 엇갈린 뒤에도 그 목소리가 귓가에서 떠나지 않았다. 어른스럽게 물러나는 것보다 한 번쯤 반칙을 쓰는 쪽을 택했고, 문을 열고 들어오는 당신을 본 순간 그 선택이 맞았다는 걸 알았다.`
              : `세 번째 만남이 다가올수록 오히려 내가 더 서툴러졌다. 늘 여유롭던 손끝이 와인잔 앞에서 미세하게 떨릴 만큼, 이미 많이 기울어 있었다.`,
            `영업이 끝난 밤, 불 꺼진 바에 단둘이 남아 마주 앉는 상상. 이제는 상상이 아니라 우리의 주말이 될 차례다.`,
          ]
        : [
            `파티션 뒤에 앉아 인사말을 세 번이나 연습했는데, 막상 빗소리와 함께 당신 목소리가 들리자 머릿속이 하얗게 비어버렸다. 스물아홉이나 먹고 이렇게 긴장할 줄은 몰랐다.`,
            `${clue ? `당신이 ‘${clue}’ 이야기를 꺼냈을 때, 나는 무의식중에 스케치북 귀퉁이에 그 단어를 적어두었다.` : "대화 내내 당신의 말투 하나하나가 조용히 마음에 내려앉았다."} 들키면 조금 부끄러울 만큼, 처음부터 마음이 크게 기울어 있었다.`,
            hadSwitchTwist
              ? `다른 분과 2화를 시작했다는 걸 알면서도 도저히 마음을 접을 수가 없었다. 염치없지만 마지막으로 보낸 메시지에 정말로 달려와 줬을 때, 평생 잊지 못할 안도감이 밀려왔다.`
              : `한강 바람을 맞으며 나란히 걷던 밤, 나는 확신했다. 좋은 공간은 화려한 설계가 아니라 누구와 마주 앉아 있느냐로 완성된다는 걸.`,
            `서툴고 여전히 작은 말에도 귀가 빨개지겠지만, 앞으로의 모든 계절은 당신 취향으로 가득 채워주고 싶다.`,
          ];

  return {
    id: `novel-${character.id}-${Date.now()}`,
    characterId: character.id,
    characterName: character.name,
    bookTitle,
    subtitle: `${character.name} × 당신 · 「${endingTitle}」 완결 단편`,
    logline: hadSwitchTwist
      ? `블라인드 너머의 첫 떨림, 그리고 한 통의 비밀 메시지로 운명이 뒤바뀐 두 사람의 로맨스.`
      : `얼굴을 가린 채 시작된 빗소리와 목소리의 기록이, 세 번의 만남 끝에 진짜 사랑이 되기까지.`,
    endingTier,
    endingTitle,
    hadSwitchTwist,
    tags: [
      "#블라인드소개팅",
      `#${character.name}`,
      ...(hadSwitchTwist ? ["#환승로맨스"] : ["#직진로맨스"]),
      endingTier === "SECRET" ? "#시크릿엔딩" : "#남주시점외전",
    ],
    chapters: [
      {
        chapterNumber: 1,
        tag: "1장 · 블라인드",
        title: ep1.title,
        pov: "third",
        paragraphs: [
          `${ep1.location}에는 ${ep1.timeAndWeather}이(가) 은은하게 깔려 있었다. 시선을 가로막은 파티션 너머로 잔을 내려놓는 작은 기척과 함께, ${character.name}의 목소리가 처음 건너왔다.`,
          ep1UserQuote
            ? `“${ep1UserQuote}” 가볍게 던진 첫마디에 파티션 너머에서 낮고 기분 좋은 웃음소리가 번졌다.`
            : `얼굴을 볼 수 없다는 사실이 오히려 어색함 대신 묘한 집중력을 만들어냈다. 말 한마디의 온도와 짧은 침묵까지 또렷하게 전해졌다.`,
          `${character.name}은(는) 차분한 듯하면서도 결정적인 순간마다 살짝 허점을 보이며 거리를 좁혀왔다.${clue ? ` 특히 ‘${clue}’ 이야기가 나왔을 때, 그의 목소리에는 숨길 수 없는 반가움이 묻어났다.` : ""}`,
          `여섯 번의 주고받음이 끝날 무렵, 두 사람은 이미 알고 있었다. 가림막이 걷히는 순간 이 만남은 결코 가볍게 끝나지 않으리라는 것을.`,
        ],
        quoteHighlight:
          ep1UserQuote ||
          "얼굴을 보지 않았는데도, 목소리만으로 이렇게 마음이 기울 수 있구나.",
        illustrationPrompt: `Romantic blind date scene at ${ep1.location}, warm atmospheric moody lighting, wooden partition softly separating the table, male protagonist holding a drink with a shy subtle smile, cinematic shallow depth of field`,
        illustrationCaption: `파티션 너머로 처음 전해진 ${character.name}의 온도`,
        illustrationUrl: null,
      },
      {
        chapterNumber: 2,
        tag: ch2Tag,
        title: ch2Title,
        pov: "third",
        paragraphs: ch2Paragraphs,
        quoteHighlight:
          ep2ModelQuote ||
          (hadSwitchTwist
            ? "진짜 와주신 거예요? 이쪽으로 오신 거 절대 후회 안 하게 해드릴게요."
            : "드디어 가림막 없이 마주 앉네요. 생각했던 것보다 훨씬 더 반칙이에요."),
        illustrationPrompt: `Intimate evening face-to-face date at ${ep2.location}, glowing city bokeh and ${ep2.timeAndWeather} mood, male protagonist looking directly toward the viewer with a tender fluttering gaze, holding a thoughtful small drink or gift`,
        illustrationCaption: hadSwitchTwist
          ? `한 통의 비밀 메시지 끝에 마주 선 두 사람`
          : `블라인드가 걷히고 처음 눈을 맞춘 밤`,
        illustrationUrl: null,
      },
      {
        chapterNumber: 3,
        tag: "3장 · 다음은 너",
        title: endingTitle,
        pov: "third",
        paragraphs: [
          `${ep3.location}의 공기는 이전 두 번의 만남보다 훨씬 깊고 고요했다. ${ep3.timeAndWeather} 사이로 흐르는 음악이 두 사람 사이의 거리감을 한 뼘 더 좁혀 놓았다.`,
          `${character.name}은(는) 1화의 첫인상부터 2화의 기억까지 차근차근 되짚어 나갔다. 평소 장난기나 여유 뒤에 숨겨두었던 진심이 그날 밤만큼은 꾸밈없이 드러났다.`,
          ep3ModelQuote
            ? `“${ep3ModelQuote}”`
            : `“처음엔 그냥 궁금했는데, 이제는 다음 약속 없는 주말이 상상이 안 가요. 앞으로도 계속 내 옆에 있어 줄래요?”`,
          endingTier === "SOME"
            ? `아직 완벽한 이름표를 붙이진 않았지만, 마주 잡은 시선 속에는 다음 주를 기약하는 뜨거운 확신이 남아 있었다. 두 사람의 이야기는 이제 막 본편을 열었을 뿐이었다.`
            : `고개를 끄덕인 순간, 그의 표정에서 긴장이 스르르 풀리며 환한 미소가 번졌다. 블라인드 너머의 낯선 목소리로 시작된 인연은 그렇게, 서로의 가장 확실한 ‘다음’이 되었다.`,
        ],
        quoteHighlight:
          ep3ModelQuote ||
          "이제는 소개팅 상대가 아니라, 앞으로의 모든 계절을 함께하고 싶은 사람이에요.",
        illustrationPrompt: `Climax romantic confession scene at ${ep3.location}, warm golden sunset and intimate candlelight atmosphere, male protagonist gazing deeply with sincere affectionate expression, emotional Korean romance manhwa finale`,
        illustrationCaption: `${ep3.location}, 서로의 ‘다음’이 확정된 순간`,
        illustrationUrl: null,
      },
      {
        chapterNumber: 4,
        tag: `외전 · ${character.name}의 시점`,
        title: `그날, 내가 말하지 못했던 속마음`,
        pov: "male_lead",
        paragraphs: malePovParagraphs,
        quoteHighlight:
          character.id === "siwoo_02"
            ? "내 프레임에 다른 사람을 담을 생각은 처음부터 없었으니까."
            : character.id === "taeo_03"
              ? "늘 여유롭던 손끝이 떨릴 만큼, 이미 많이 기울어 있었다."
              : "앞으로의 모든 계절은 당신 취향으로 가득 채워주고 싶다.",
        illustrationPrompt: `Quiet intimate solo portrait of the male protagonist alone late at night after the date, soft moonlight by a window, holding a small keepsake or coffee cup, gentle fond smile thinking about someone special, lyrical atmosphere`,
        illustrationCaption: `[외전] ${character.name}의 1인칭 비밀 독백`,
        illustrationUrl: null,
      },
    ],
    authorNote: `「다음은 너」에서 당신과 ${character.name}이(가) 직접 써 내려간 한 권의 기록입니다.`,
    createdAt: new Date().toISOString(),
  };
}

function escapeHtml(text: string | number): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function exportDatingNovelHtml(
  book: DatingNovelBook,
  character: DatingCharacter,
): string {
  const chaptersHtml = book.chapters
    .map((ch) => {
      const imgBlock = ch.illustrationUrl
        ? `<figure class="illus"><img src="${escapeHtml(ch.illustrationUrl)}" alt="${escapeHtml(ch.illustrationCaption)}" /><figcaption>${escapeHtml(ch.illustrationCaption)}</figcaption></figure>`
        : "";
      const paras = ch.paragraphs
        .map((p) => `<p>${escapeHtml(p)}</p>`)
        .join("\n");
      return `<section class="chapter ${ch.pov === "male_lead" ? "side-story" : ""}">
  <div class="ch-tag">${escapeHtml(ch.tag)}${ch.pov === "male_lead" ? " · 1인칭 외전" : ""}</div>
  <h2>${escapeHtml(ch.title)}</h2>
  ${imgBlock}
  <blockquote>“${escapeHtml(ch.quoteHighlight)}”</blockquote>
  <div class="body">${paras}</div>
</section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(book.bookTitle)} — 다음은 너</title>
<style>
  body { margin:0; background:#120E18; color:#F5EEF2; font-family:'Apple SD Gothic Neo','Pretendard',serif; line-height:1.95; }
  main { max-width:740px; margin:0 auto; padding:48px 24px 80px; }
  header { text-align:center; padding-bottom:36px; border-bottom:1px solid rgba(255,255,255,0.12); margin-bottom:44px; }
  .badge { display:inline-block; padding:6px 14px; border-radius:999px; background:rgba(244,169,168,0.18); color:#F4A9A8; font-size:12px; font-weight:700; letter-spacing:0.08em; }
  h1 { font-size:32px; margin:16px 0 8px; color:#FFF7F5; }
  .sub { color:#D3BFC9; font-size:14px; margin:0 0 14px; }
  .logline { color:#B9A5B0; font-size:14px; font-style:italic; }
  .chapter { margin-bottom:56px; padding-bottom:40px; border-bottom:1px solid rgba(255,255,255,0.08); }
  .side-story { background:rgba(252,211,77,0.06); border:1px solid rgba(252,211,77,0.25); border-radius:20px; padding:28px; }
  .ch-tag { color:#F4A9A8; font-size:12px; font-weight:700; letter-spacing:0.08em; }
  h2 { font-size:22px; margin:8px 0 20px; color:#FFFFFF; }
  blockquote { margin:20px 0 24px; padding:14px 18px; border-left:3px solid #F4A9A8; background:rgba(244,169,168,0.08); border-radius:0 12px 12px 0; color:#FFE8EC; font-style:italic; }
  .body p { margin:0 0 18px; font-size:16px; color:#EDE4E9; }
  .illus { margin:20px 0 24px; }
  .illus img { width:100%; border-radius:16px; display:block; }
  .illus figcaption { text-align:center; font-size:12px; color:#B9A5B0; margin-top:8px; }
  footer { text-align:center; color:#9E8B96; font-size:13px; margin-top:40px; }
</style>
</head>
<body>
<main>
  <header>
    <span class="badge">NEXT IS YOU · ${escapeHtml(book.endingTier)} ENDING NOVEL</span>
    <h1>${escapeHtml(book.bookTitle)}</h1>
    <p class="sub">${escapeHtml(book.subtitle)} · ${escapeHtml(character.age)}세 ${escapeHtml(character.job)}</p>
    <p class="logline">${escapeHtml(book.logline)}</p>
  </header>
  ${chaptersHtml}
  <footer>${escapeHtml(book.authorNote)}</footer>
</main>
</body>
</html>`;
}
