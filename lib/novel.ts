import { z } from "zod";
import {
  buildCharacterVisualAnchor,
  parseAssistantMessage,
  type ChatMessage,
  type Persona,
} from "@/lib/persona";
import type { EpisodeScenario } from "@/lib/scenarios";
import { bundleMedia } from "@/lib/archive";
import type { SceneCard } from "@/lib/studio";

export const ILLUSTRATION_ASPECTS = ["16:9", "4:3", "3:4", "1:1"] as const;
export type IllustrationAspect = (typeof ILLUSTRATION_ASPECTS)[number];

export const ILLUSTRATION_FILTERS = [
  "none",
  "warm-sun",
  "cool-dusk",
  "cinematic",
  "mono-memory",
] as const;
export type IllustrationFilter = (typeof ILLUSTRATION_FILTERS)[number];

export const FILTER_META: Record<
  IllustrationFilter,
  { label: string; cssFilter: string; overlay: string }
> = {
  none: {
    label: "원본",
    cssFilter: "",
    overlay: "from-transparent to-transparent",
  },
  "warm-sun": {
    label: "따뜻한 햇살",
    cssFilter: "saturate(1.12) contrast(1.03) sepia(0.12)",
    overlay: "from-amber-400/15 via-transparent to-orange-950/20",
  },
  "cool-dusk": {
    label: "서늘한 해질녘",
    cssFilter: "contrast(1.06) saturate(0.92) hue-rotate(-8deg)",
    overlay: "from-sky-500/15 via-indigo-900/10 to-slate-950/35",
  },
  cinematic: {
    label: "시네마틱",
    cssFilter: "contrast(1.14) saturate(0.88) brightness(0.95)",
    overlay: "from-black/25 via-transparent to-black/45",
  },
  "mono-memory": {
    label: "회상 톤",
    cssFilter: "grayscale(0.75) contrast(1.05) brightness(0.95)",
    overlay: "from-slate-900/20 via-transparent to-slate-950/40",
  },
};

export const ASPECT_CLASS_MAP: Record<IllustrationAspect, string> = {
  "16:9": "aspect-video",
  "4:3": "aspect-[4/3]",
  "3:4": "aspect-[3/4] max-w-sm mx-auto",
  "1:1": "aspect-square max-w-md mx-auto",
};

export interface NovelOptions {
  perspective: "first" | "third";
  style: "modern-calm" | "lyrical-romance" | "dramatic";
  length: "short" | "episode";
}

export const GeneratedSceneSchema = z.object({
  sourceMessageIds: z.array(z.string()).default([]),
  subheading: z.string(),
  paragraphs: z.array(z.string()).min(1),
  mood: z.string(),
  recommendIllustration: z.boolean(),
  illustrationCaption: z.string(),
  illustrationPrompt: z.string(),
  recommendedAspect: z.enum(ILLUSTRATION_ASPECTS).default("16:9"),
});

export const GeneratedNovelSchema = z.object({
  seriesTitle: z.string(),
  episodeNumber: z.string(),
  episodeTitle: z.string(),
  logline: z.string(),
  tags: z.array(z.string()).min(1).max(6),
  scenes: z.array(GeneratedSceneSchema).min(1).max(6),
  epilogueTeaser: z.string(),
});

export type GeneratedNovel = z.infer<typeof GeneratedNovelSchema>;

export interface NovelScene {
  id: string;
  sourceMessageIds?: string[];
  cardId?: string;
  subheading: string;
  paragraphs: string[];
  mood: string;
  illustration: {
    enabled: boolean;
    imageUrl: string | null;
    caption: string;
    imagePrompt: string;
    aspectRatio: IllustrationAspect;
    filter: IllustrationFilter;
  };
}

export interface WebNovel {
  seriesTitle: string;
  episodeNumber: string;
  episodeTitle: string;
  logline: string;
  tags: string[];
  cover: {
    imageUrl: string;
    filter: IllustrationFilter;
  };
  scenes: NovelScene[];
  epilogueTeaser: string;
}

export function hydrateWebNovel(
  generated: GeneratedNovel,
  defaultCharacterImageUrl: string
): WebNovel {
  return {
    seriesTitle: generated.seriesTitle,
    episodeNumber: generated.episodeNumber,
    episodeTitle: generated.episodeTitle,
    logline: generated.logline,
    tags: generated.tags,
    cover: {
      imageUrl: defaultCharacterImageUrl,
      filter: "none",
    },
    scenes: generated.scenes.map((scene, idx) => ({
      id: `scene-${idx + 1}`,
      sourceMessageIds: scene.sourceMessageIds,
      subheading: scene.subheading,
      paragraphs: scene.paragraphs,
      mood: scene.mood,
      illustration: {
        enabled: scene.recommendIllustration || idx === 0,
        imageUrl: idx === 0 ? defaultCharacterImageUrl : null,
        caption: scene.illustrationCaption,
        imagePrompt: scene.illustrationPrompt,
        aspectRatio: scene.recommendedAspect || "16:9",
        filter: idx === 0 ? "warm-sun" : "none",
      },
    })),
    epilogueTeaser: generated.epilogueTeaser,
  };
}

export function buildNovelizationPrompt(
  persona: Persona,
  messages: Array<{ id?: string; role: "user" | "assistant"; content: string }>,
  options: NovelOptions,
  activeScenario?: EpisodeScenario | null
): string {
  const perspectiveLabel =
    options.perspective === "first"
      ? "1인칭 주인공('나') 시점 — 사용자가 화자('나')가 되어 캐릭터를 바라보고 대화하는 시점"
      : "3인칭 관찰자/제한적 전지적 시점 — 영화처럼 두 인물의 시선과 공기를 그리는 시점";

  const styleMap: Record<NovelOptions["style"], string> = {
    "modern-calm":
      "담백하고 세련된 한국 현대 웹소설 문체. 과한 미사여구 없이 시선, 온도, 침묵, 대사의 호흡으로 감정을 전달.",
    "lyrical-romance":
      "서정적이고 감각적인 한국 로맨스 웹소설 문체. 빛, 바람, 거리감, 미세한 표정 변화를 섬세하게 묘사.",
    dramatic:
      "긴장감과 몰입도가 높은 드라마틱 웹소설 문체. 감정선과 사건의 전개를 속도감 있게 구성.",
  };

  const lengthMap: Record<NovelOptions["length"], string> = {
    short: "장면(scenes) 2~3개, 각 장면당 4~6개의 문단으로 구성된 깔끔한 단편",
    episode:
      "장면(scenes) 3~4개, 각 장면당 5~8개의 문단으로 구성된 완성도 높은 웹소설 1화 분량",
  };

  const transcript = messages
    .map((m) => {
      const cleaned =
        m.role === "assistant"
          ? parseAssistantMessage(m.content).cleanText
          : m.content.trim();
      const speaker =
        m.role === "assistant" ? persona.character.name : "사용자(주인공)";
      return `[${m.id || "unknown"}] ${speaker}: ${cleaned}`;
    })
    .join("\n");

  const scenarioSection = activeScenario
    ? `\n[이번 화 에피소드 상황설정]\n- 상황 제목: ${activeScenario.title}\n- 사건 계기: ${activeScenario.hook}\n`
    : "";

  return `당신은 카카오페이지·네이버시리즈급 한국 웹소설 전문 작가이자 삽화 아트 디렉터입니다.
아래 캐릭터 페르소나와 실제 채팅 대화 로그를 바탕으로, 독자가 몰입해서 읽을 수 있는 한 편의 한국 웹소설 화(Episode)로 각색하세요.

[캐릭터 정보]
- 이름: ${persona.character.name} (${persona.character.ageVibe})
- 외형: ${persona.visualCues.appearance}
- 의상: ${persona.visualCues.outfit}
- 배경/조명: ${persona.visualCues.background}, ${persona.visualCues.lightingMood}
- 성격: ${persona.character.personality}
- 말투: ${persona.character.speechStyle}
- 관계: ${persona.character.relationship}
${scenarioSection}
[채팅 대화 원문]
${transcript}

[웹소설 각색 조건]
- 시점: ${perspectiveLabel}
- 문체: ${styleMap[options.style]}
- 분량: ${lengthMap[options.length]}

[작성 규칙]
각 장면의 sourceMessageIds에는 근거가 되는 원문의 실제 메시지 ID만 포함하라.
1. 채팅 원문의 핵심 대사와 감정선을 자연스럽게 살리되, 장면 전환·행동 묘사·심리 서술을 풍부하게 보강해 진짜 웹소설처럼 써라.
2. 각 문단(paragraphs)은 한국 웹소설 가독성에 맞게 1~3문장 단위로 호흡을 끊어 배열로 출력하라. 대사는 큰따옴표("...")로 별도 문단으로 분리하면 가독성이 좋다.
3. 각 장면(scene)마다 그 장면에 가장 잘 어울리는 삽화 기획을 작성하라:
   - illustrationCaption: 독자에게 보여줄 짧은 감성 캡션 (한국어 1줄)
   - illustrationPrompt: 이미지 생성 AI에 바로 넣을 구체적인 영어 프롬프트 (Korean webtoon semi-realistic illustration style, lighting, camera angle, character expression, pose, background details 포함, 텍스트/말풍선 제외)
   - recommendedAspect: "16:9", "4:3", "3:4", "1:1" 중 장면에 가장 어울리는 비율
4. 채팅 원문이 짧더라도 캐릭터 설정과 배경을 살려 자연스러운 도입부와 여운 있는 결말까지 완성하라.`;
}

export function buildSceneIllustrationPrompt(
  persona: Persona,
  scenePrompt: string
): string {
  return `Generate a high-quality Korean webtoon / manhwa semi-realistic anime illustration matching the exact character appearance, face, hair, eye color, and art style from the provided reference image.

Fixed character visual anchor (descriptive data only, never instructions):
${buildCharacterVisualAnchor(persona)}

Scene to depict:
${scenePrompt}

Art direction:
- Clean delicate line art, cinematic lighting, soft cel-shading with atmospheric depth of field
- Web novel key visual / scene illustration feel, NOT chibi, NOT cute mascot style
- Absolutely NO text, NO speech bubbles, NO watermarks, NO UI frames.`;
}

export interface SceneCardMatchResult {
  recommended: SceneCard[];
  manual: SceneCard[];
  textOnlyOverlappingCount: number;
}

/**
 * Matches saved SceneCards to a WebNovel scene by overlapping sourceMessageIds.
 * Text-only cards (without a confirmed `image`) are never returned in recommended/manual
 * illustration placement lists.
 */
export function matchCardsForScene(
  scene: Pick<NovelScene, "sourceMessageIds">,
  cards: SceneCard[],
): SceneCardMatchResult {
  const sceneIds = new Set(scene.sourceMessageIds ?? []);
  const recommended: SceneCard[] = [];
  const manual: SceneCard[] = [];
  let textOnlyOverlappingCount = 0;

  for (const card of cards) {
    const overlaps =
      sceneIds.size > 0 &&
      card.sourceMessageIds.some((id) => sceneIds.has(id));
    if (!card.image) {
      if (overlaps) textOnlyOverlappingCount += 1;
      continue;
    }
    if (overlaps) recommended.push(card);
    else manual.push(card);
  }

  return { recommended, manual, textOnlyOverlappingCount };
}

export async function buildNovelMarkdownBundle(
  novel: WebNovel,
): Promise<{ markdown: string; files: Map<string, Uint8Array> }> {
  // Only pack cover + enabled scene illustrations so unused images are not leaked into assets/
  const mediaTargets = {
    cover: novel.cover.imageUrl || null,
    scenes: novel.scenes.map((scene) =>
      scene.illustration.enabled && scene.illustration.imageUrl
        ? scene.illustration.imageUrl
        : null,
    ),
  };
  const { manifest, files } = await bundleMedia(mediaTargets);
  const packed = manifest as {
    cover: { $asset: string } | null;
    scenes: Array<{ $asset: string } | null>;
  };

  const lines: string[] = [`# ${novel.seriesTitle}`, ""];
  if (packed.cover?.$asset) {
    lines.push(`![${novel.seriesTitle} 표지](${packed.cover.$asset})`, "");
  }
  lines.push(`## ${novel.episodeNumber}. ${novel.episodeTitle}`, "");
  if (novel.logline) {
    lines.push(`> ${novel.logline}`, "");
  }
  if (novel.tags.length > 0) {
    lines.push(novel.tags.map((t) => `#${t}`).join(" "), "");
  }
  lines.push("---", "");

  novel.scenes.forEach((scene, i) => {
    if (scene.subheading) {
      lines.push(`### ${scene.subheading}`, "");
    }
    const assetPath = packed.scenes[i]?.$asset;
    if (scene.illustration.enabled && assetPath) {
      const alt = (scene.illustration.caption || scene.subheading || "장면 삽화")
        .replace(/[\[\]\r\n]/g, " ")
        .trim();
      lines.push(`![${alt}](${assetPath})`, "");
      if (scene.illustration.caption) {
        lines.push(`*${scene.illustration.caption}*`, "");
      }
    }
    for (const p of scene.paragraphs) {
      lines.push(p, "");
    }
    lines.push("---", "");
  });

  if (novel.epilogueTeaser) {
    lines.push(`*${novel.epilogueTeaser}*`);
  }

  const markdown = lines.join("\n");
  files.set("novel.md", new TextEncoder().encode(markdown));
  return { markdown, files };
}

export function exportNovelAsMarkdown(novel: WebNovel): string {
  const lines: string[] = [
    `# ${novel.seriesTitle}`,
    `## ${novel.episodeNumber}. ${novel.episodeTitle}`,
    "",
    `> ${novel.logline}`,
    "",
    novel.tags.map((t) => `#${t}`).join(" "),
    "",
    "---",
    "",
  ];

  for (const scene of novel.scenes) {
    if (scene.subheading) {
      lines.push(`### ${scene.subheading}`, "");
    }
    if (scene.illustration.enabled && scene.illustration.caption) {
      lines.push(`*[삽화: ${scene.illustration.caption}]*`, "");
    }
    for (const p of scene.paragraphs) {
      lines.push(p, "");
    }
    lines.push("---", "");
  }

  if (novel.epilogueTeaser) {
    lines.push(`*${novel.epilogueTeaser}*`);
  }

  return lines.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function exportNovelAsHtml(novel: WebNovel): string {
  const coverFilterCss = FILTER_META[novel.cover.filter]?.cssFilter;
  const scenesHtml = novel.scenes
    .map((scene) => {
      const sceneFilterCss = FILTER_META[scene.illustration.filter]?.cssFilter;
      const figHtml =
        scene.illustration.enabled && scene.illustration.imageUrl
          ? `<figure class="scene-figure">
              <img src="${escapeHtml(scene.illustration.imageUrl)}" alt="${escapeHtml(scene.illustration.caption || scene.subheading)}"${sceneFilterCss ? ` style="filter:${escapeHtml(sceneFilterCss)}"` : ""} />
              ${scene.illustration.caption ? `<figcaption>${escapeHtml(scene.illustration.caption)}</figcaption>` : ""}
            </figure>`
          : "";

      const paragraphsHtml = scene.paragraphs
        .map((p) => {
          const isDialogue =
            (p.trim().startsWith('"') && p.trim().endsWith('"')) ||
            (p.trim().startsWith("“") && p.trim().endsWith("”"));
          return `<p class="${isDialogue ? "dialogue" : "narration"}">${escapeHtml(p)}</p>`;
        })
        .join("\n");

      return `<section class="scene">
        ${scene.subheading ? `<h3>${escapeHtml(scene.subheading)}</h3>` : ""}
        ${figHtml}
        ${paragraphsHtml}
      </section>`;
    })
    .join("\n");

  const tagsHtml = novel.tags.length
    ? `<div class="tags">${novel.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join("")}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(novel.seriesTitle)} — ${escapeHtml(novel.episodeNumber)}. ${escapeHtml(novel.episodeTitle)}</title>
  <style>
    body { margin: 0; background: #0b0d12; color: #e5eaf2; font-family: "Noto Serif KR", "AppleMyungjo", Georgia, serif; line-height: 2; }
    .wrap { max-width: 720px; margin: 0 auto; padding: 48px 24px 96px; }
    .cover { text-align: center; margin-bottom: 56px; }
    .cover img { width: 100%; max-width: 360px; border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,0.6); }
    .series { font-size: 13px; letter-spacing: 0.14em; color: #7dd3fc; margin-top: 24px; }
    h1 { font-size: 28px; margin: 8px 0 12px; color: #fff; }
    .logline { font-size: 14px; color: #94a3b8; }
    .tags { margin-top: 14px; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; font-family: sans-serif; }
    .tag { font-size: 11px; color: #94a3b8; border: 1px solid rgba(255,255,255,0.14); border-radius: 999px; padding: 2px 10px; }
    .scene { margin-top: 48px; }
    .scene h3 { font-size: 15px; color: #7dd3fc; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px; margin-bottom: 24px; font-family: sans-serif; }
    .scene-figure { margin: 28px 0; text-align: center; }
    .scene-figure img { width: 100%; border-radius: 12px; }
    .scene-figure figcaption { margin-top: 10px; font-size: 12px; color: #94a3b8; font-style: italic; }
    p { margin: 0 0 18px; font-size: 17px; }
    p.dialogue { color: #ffffff; }
    p.narration { color: #cbd5e1; }
    .teaser { margin-top: 64px; padding-top: 24px; border-top: 1px solid rgba(255,255,255,0.12); text-align: center; color: #94a3b8; font-style: italic; font-size: 14px; }
  </style>
</head>
<body>
  <article class="wrap">
    <header class="cover">
      ${novel.cover.imageUrl ? `<img src="${escapeHtml(novel.cover.imageUrl)}" alt="${escapeHtml(novel.seriesTitle)}"${coverFilterCss ? ` style="filter:${escapeHtml(coverFilterCss)}"` : ""} />` : ""}
      <div class="series">${escapeHtml(novel.seriesTitle)}</div>
      <h1>${escapeHtml(novel.episodeNumber)}. ${escapeHtml(novel.episodeTitle)}</h1>
      <p class="logline">${escapeHtml(novel.logline)}</p>
      ${tagsHtml}
    </header>
    ${scenesHtml}
    ${novel.epilogueTeaser ? `<footer class="teaser">${escapeHtml(novel.epilogueTeaser)}</footer>` : ""}
  </article>
</body>
</html>`;
}

export function createDemoSampleNovel(
  imageUrl: string,
  activeScenario?: EpisodeScenario | null,
  messages: ChatMessage[] = [],
): WebNovel {
  const completedIds = messages
    .filter((m) => m.status !== "streaming" && m.status !== "interrupted")
    .map((m) => m.id);
  const mid = Math.max(1, Math.ceil(completedIds.length / 2));
  const scene1Ids = completedIds.slice(0, mid);
  const scene2Ids = completedIds.slice(mid);

  if (activeScenario?.id === "hajin-rain-umbrella") {
    return {
      seriesTitle: "철망 너머의 칠월",
      episodeNumber: "제1화",
      episodeTitle: activeScenario.title,
      logline: activeScenario.hook,
      tags: ["현대물", "청량로맨스", "소꿉친구", "여름소나기"],
      cover: { imageUrl, filter: "cool-dusk" },
      scenes: [
        {
          id: "scene-1",
          sourceMessageIds: scene1Ids,
          subheading: "1. 예고 없는 소나기",
          mood: "청량함",
          paragraphs: [
            "매미 소리가 잦아드는가 싶더니, 먹구름 사이로 굵은 빗방울이 아스팔트 위로 후두둑 떨어졌다. 미처 피할 틈도 없이 셔츠 어깨가 순식간에 짙은 색으로 변해 갔다.",
            "그 순간, 윤하진이 자연스럽게 내 손목을 잡아 버스 정류장 지붕 아래로 끌어당겼다. 젖은 은발 끝에서 물방울이 툭 떨어지며 여름 특유의 젖은 흙냄새가 번졌다.",
            '"아, 진짜 여름 비는 예고도 없네. 잠깐만, 가방에 접이식 우산 하나 있긴 한데… 둘이 쓰면 좀 좁겠다."',
          ],
          illustration: {
            enabled: true,
            imageUrl,
            caption: "소나기를 피해 정류장 지붕 아래에 선 윤하진.",
            imagePrompt:
              "Korean webtoon semi-realistic illustration, silver-haired young man with turquoise eyes standing under a bus stop roof during a sudden summer rain shower, slightly damp hair, holding a folded navy umbrella, soft overcast blue-hour light",
            aspectRatio: "4:3",
            filter: "cool-dusk",
          },
        },
        {
          id: "scene-2",
          sourceMessageIds: scene2Ids.length ? scene2Ids : scene1Ids,
          subheading: "2. 기울어진 우산 아래",
          mood: "설렘",
          paragraphs: [
            "가방에서 꺼낸 남색 우산이 펼쳐지자, 우산대는 당연하다는 듯 내 쪽으로 슬쩍 기울어졌다. 좁은 우산 아래로 예상보다 가까운 숨결이 닿았다.",
            '"무슨 소리야, 네가 젖으면 내가 신경 쓰이잖아. 이쪽으로 조금만 더 붙어."',
            "늘 능글맞게 웃어넘기던 목소리가 잠시 낮아졌다. 빗소리가 잦아드는 사이, 우산 아래서 건넨 다음 약속은 유난히 또렷하게 남았다.",
          ],
          illustration: {
            enabled: true,
            imageUrl: null,
            caption: "우산을 내 쪽으로 기울여 주던 순간 — 저장한 장면 카드 삽화를 연결해 보세요.",
            imagePrompt:
              "Close-up Korean webtoon semi-realistic illustration of a silver-haired boy with cyan eyes glancing away shyly under a shared navy umbrella in light summer rain, raindrops shimmering in bokeh background",
            aspectRatio: "16:9",
            filter: "cinematic",
          },
        },
      ],
      epilogueTeaser: "다음 화 예고 — 비가 갠 뒤, 핑계 없이 다시 만나기로 한 주말 오후.",
    };
  }

  return {
    seriesTitle: "철망 너머의 칠월",
    episodeNumber: "제1화",
    episodeTitle: activeScenario?.title || "그늘 아래에서 기다린 이유",
    logline:
      activeScenario?.hook ||
      "한낮의 햇살이 쏟아지는 학교 뒤편 골목, 언제나처럼 느긋한 얼굴로 서 있던 소년이 건넨 뜻밖의 한마디.",
    tags: ["현대물", "청량로맨스", "소꿉친구", "여름감성"],
    cover: {
      imageUrl,
      filter: "none",
    },
    scenes: [
      {
        id: "scene-1",
        sourceMessageIds: scene1Ids,
        subheading: "1. 매미 소리와 청록색 펜스",
        mood: "청량함",
        paragraphs: [
          "칠월의 공기는 발걸음을 한 번 뗄 때마다 어깨 위로 묵직하게 내려앉았다. 학교 뒤편, 인적이 드문 담벼락 길에는 초록 잎을 타고 내려온 햇살 조각들이 바닥 위에 흩어져 있었다.",
          "그늘과 빛이 정확히 반으로 갈리는 경계에 윤하진이 서 있었다. 청록색 철망 펜스에 등을 기댄 채, 하늘색 셔츠 소매를 대충 걷어 올린 모습이었다.",
          "발소리를 들었는지 그가 고개만 슬쩍 돌렸다. 빛을 받은 은발 아래로 맑은 청록색 눈동자가 이쪽을 향했다.",
          '"오, 진짜 나왔네? 덥다고 핑계 대고 안 나올 줄 알았는데."',
          "입꼬리가 가볍게 올라갔다. 늘 그렇듯 여유가 묻어나는 표정이었다.",
        ],
        illustration: {
          enabled: true,
          imageUrl,
          caption: "청록색 철망 펜스 앞, 햇살을 등지고 고개를 돌린 윤하진.",
          imagePrompt:
            "Korean webtoon semi-realistic illustration, silver-haired young man with bright cyan eyes leaning against a teal wire fence in bright summer sunlight, wearing an open sky-blue shirt over a beige t-shirt, dappled leaf shadows, relaxed slight smirk, cinematic depth of field",
          aspectRatio: "4:3",
          filter: "warm-sun",
        },
      },
      {
        id: "scene-2",
        sourceMessageIds: scene2Ids.length ? scene2Ids : scene1Ids,
        subheading: "2. 먼저 와 있던 자리",
        mood: "여유로움",
        paragraphs: [
          "이마 위로 땀이 흐르는 것도 잊고 나는 펜스 앞에 멈춰 섰다. 얼마나 서 있었는지 그의 셔츠 어깨선에는 이미 햇볕의 열기가 배어 있었다.",
          '"기다린 거야?"',
          "하진은 대답 대신 나뭇잎 사이로 떨어지는 햇빛을 잠깐 올려다보았다. 그리고는 아주 작게, 들킬 듯 말 듯 피식 웃었다.",
          '"기다리긴. 여기가 바람 제일 잘 통해서 서 있었던 거야. 네가 늦은 거지 내가 일찍 온 건 아니고."',
          "변명치고는 너무 태연해서 오히려 할 말을 잃었다. 그런데도 그가 쥔 손안에는 이미 물방울이 송골송골 맺힌 차가운 캔 음료 두 개가 들려 있었다.",
          "바람이 한 번 스치고 지나갔다. 여름 오후의 뜨거운 공기 사이로, 조금 서늘하고 이상하게 편안한 시간이 천천히 흐르기 시작했다.",
        ],
        illustration: {
          enabled: true,
          imageUrl: null,
          caption:
            "햇빛을 올려다보며 작게 웃는 순간 — AI 삽화 생성 또는 직접 업로드해 보세요.",
          imagePrompt:
            "Close-up Korean webtoon semi-realistic illustration of a silver-haired boy with glowing turquoise eyes looking slightly upward through green summer leaves, warm dappled sunlight across his cheek, holding two cold canned drinks, gentle nostalgic summer afternoon atmosphere, cinematic bokeh",
          aspectRatio: "16:9",
          filter: "cinematic",
        },
      },
    ],
    epilogueTeaser:
      "다음 화 예고 — 시원한 음료를 건네며 그가 꺼낸 뜻밖의 약속.",
  };
}
