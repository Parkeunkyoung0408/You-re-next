"use client";

import { useState, type ChangeEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  PenLine,
  RefreshCw,
  Sparkles,
  Trash2,
  User,
  Wand2,
} from "lucide-react";
import type { ChatMessage, Persona } from "@/lib/persona";
import {
  ASPECT_CLASS_MAP,
  buildNovelMarkdownBundle,
  createDemoSampleNovel,
  exportNovelAsHtml,
  exportNovelAsMarkdown,
  FILTER_META,
  hydrateWebNovel,
  ILLUSTRATION_ASPECTS,
  ILLUSTRATION_FILTERS,
  matchCardsForScene,
  type IllustrationAspect,
  type IllustrationFilter,
  type NovelOptions,
  type NovelScene,
  type WebNovel,
} from "@/lib/novel";
import { imageUrlToBase64 } from "@/lib/imageResize";
import { normalizeDataUrlToWebp } from "@/lib/mediaAssets";

import { useStudio } from "./StudioProvider";
import { zipFiles } from "@/lib/archive";
import { download, readImage } from "@/lib/clientMedia";

interface WebNovelStageProps {
  persona: Persona;
  characterImageUrl: string;
  messages: ChatMessage[];
  novel: WebNovel | null;
  onChangeNovel: (next: WebNovel | null) => void;
  onBackToChat: () => void;
}

type ReaderTheme = "dark" | "sepia" | "light";
type ReaderFont = "serif" | "sans";
type ReaderSize = "sm" | "md" | "lg";

const READER_THEME_STYLES: Record<
  ReaderTheme,
  {
    bg: string;
    card: string;
    heading: string;
    narration: string;
    dialogue: string;
    muted: string;
    border: string;
  }
> = {
  dark: {
    bg: "bg-[#0B0D12]",
    card: "bg-[#11151E]",
    heading: "text-white",
    narration: "text-slate-300",
    dialogue: "text-white",
    muted: "text-slate-400",
    border: "border-white/10",
  },
  sepia: {
    bg: "bg-[#F4EEE1]",
    card: "bg-[#FAF6EC]",
    heading: "text-[#2B2219]",
    narration: "text-[#433629]",
    dialogue: "text-[#1E160F]",
    muted: "text-[#7A6A58]",
    border: "border-[#DDD2BE]",
  },
  light: {
    bg: "bg-[#F8FAFC]",
    card: "bg-white",
    heading: "text-slate-900",
    narration: "text-slate-700",
    dialogue: "text-slate-950",
    muted: "text-slate-500",
    border: "border-slate-200",
  },
};

const READER_SIZE_CLASS: Record<ReaderSize, string> = {
  sm: "text-[15px] leading-[1.95]",
  md: "text-[17px] leading-[2.05]",
  lg: "text-[19px] leading-[2.15]",
};

export default function WebNovelStage({
  persona,
  characterImageUrl,
  messages,
  novel,
  onChangeNovel,
  onBackToChat,
}: WebNovelStageProps) {
  const { state: studio } = useStudio();
  const [options, setOptions] = useState<NovelOptions>({
    perspective: "first",
    style: "modern-calm",
    length: "short",
  });
  const [viewMode, setViewMode] = useState<"studio" | "reader">("reader");
  const [isGeneratingNovel, setIsGeneratingNovel] = useState(false);
  const [generatingSceneId, setGeneratingSceneId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  // Reader appearance settings
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>("dark");
  const [readerFont, setReaderFont] = useState<ReaderFont>("serif");
  const [readerSize, setReaderSize] = useState<ReaderSize>("md");

  const handleGenerateNovel = async () => {
    setIsGeneratingNovel(true);
    setError(null);

    try {
      const res = await fetch("/api/novel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona,
          activeScenario: studio.activeScenario ?? null,
          messages: messages
            .filter(
              (m) => m.status !== "interrupted" && m.status !== "streaming",
            )
            .map((m) => ({ id: m.id, role: m.role, content: m.content })),
          options,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "웹소설 변환에 실패했습니다.");
      }

      const hydrated = hydrateWebNovel(data.novel, characterImageUrl);
      onChangeNovel(hydrated);
      setViewMode("reader");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "웹소설 생성 중 오류가 발생했습니다.",
      );
    } finally {
      setIsGeneratingNovel(false);
    }
  };

  const handleLoadDemoNovel = () => {
    setError(null);
    onChangeNovel(
      createDemoSampleNovel(
        characterImageUrl,
        studio.activeScenario ?? null,
        messages,
      ),
    );
    setViewMode("studio");
  };

  const updateScene = (
    sceneId: string,
    updater: (scene: NovelScene) => NovelScene,
  ) => {
    if (!novel) return;
    onChangeNovel({
      ...novel,
      scenes: novel.scenes.map((s) => (s.id === sceneId ? updater(s) : s)),
    });
  };

  const handleUploadCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !novel) return;
    try {
      const dataUrl = await readImage(file, "portrait");
      onChangeNovel({
        ...novel,
        cover: { ...novel.cover, imageUrl: dataUrl },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "표지 이미지를 불러오지 못했습니다.",
      );
    }
  };

  const handleUploadSceneImage = async (
    sceneId: string,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await readImage(file, "illustration");
      updateScene(sceneId, (s) => ({
        ...s,
        cardId: undefined,
        illustration: {
          ...s.illustration,
          enabled: true,
          imageUrl: dataUrl,
        },
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "장면 이미지를 불러오지 못했습니다.",
      );
    }
  };

  const handleGenerateSceneIllustration = async (scene: NovelScene) => {
    setGeneratingSceneId(scene.id);
    setError(null);

    try {
      const ref = await imageUrlToBase64(characterImageUrl);
      const res = await fetch("/api/illustrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona,
          prompt: scene.illustration.imagePrompt,
          aspectRatio: scene.illustration.aspectRatio,
          referenceImageBase64: ref?.base64,
          referenceMimeType: ref?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "삽화 생성에 실패했습니다.");
      }

      const optimized = await normalizeDataUrlToWebp(
        data.imageUrl,
        "illustration",
      );
      updateScene(scene.id, (s) => ({
        ...s,
        cardId: undefined,
        illustration: {
          ...s.illustration,
          enabled: true,
          imageUrl: optimized,
        },
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "삽화 생성 중 오류가 발생했습니다.",
      );
    } finally {
      setGeneratingSceneId(null);
    }
  };

  const triggerDownload = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadHtml = async () => {
    if (!novel) return;
    try {
      const copy = structuredClone(novel);
      const embed = async (url: string) => {
        const ref = await imageUrlToBase64(url);
        if (!ref) throw new Error("이미지 내보내기에 실패했어요.");
        return `data:${ref.mimeType};base64,${ref.base64}`;
      };
      if (copy.cover.imageUrl) {
        copy.cover.imageUrl = await embed(copy.cover.imageUrl);
      }
      for (const scene of copy.scenes) {
        if (scene.illustration.enabled && scene.illustration.imageUrl) {
          scene.illustration.imageUrl = await embed(
            scene.illustration.imageUrl,
          );
        }
      }
      triggerDownload(
        exportNovelAsHtml(copy),
        "web-novel.html",
        "text/html;charset=utf-8",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "내보내기 실패");
    }
  };

  const handleDownloadMarkdown = async () => {
    if (!novel) return;
    try {
      const { files } = await buildNovelMarkdownBundle(novel);
      download(zipFiles(files), "web-novel-markdown.zip");
    } catch (e) {
      setError(e instanceof Error ? e.message : "내보내기 실패");
    }
  };

  const handleCopyMarkdown = async () => {
    if (!novel) return;
    await navigator.clipboard.writeText(exportNovelAsMarkdown(novel));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  // --- Empty State: Configure & Generate Novel from Chat ---
  if (!novel) {
    return (
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/15 bg-[#10141C]">
            <img
              src={characterImageUrl}
              alt={persona.character.name}
              className="h-full w-full object-cover object-top"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#090B0F] via-[#090B0F]/75 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-6">
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-400/15 px-2.5 py-0.5 text-[11px] text-sky-200">
                <BookOpen className="h-3 w-3" />
                대화 {messages.length}턴 기록됨
              </span>
              <h2 className="text-2xl font-semibold text-white">
                {persona.character.name}
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                {persona.character.tagline}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/10 bg-[#10141C]/90 p-6 backdrop-blur-xl lg:col-span-7 lg:p-8">
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-[11px] font-medium tracking-wide text-sky-200">
                <Wand2 className="h-3 w-3" />
                CHAT TO WEB NOVEL
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                우리 이야기를 짧은 에피소드로
              </h1>
              <p className="text-sm leading-relaxed text-slate-400">
                지금까지 나눈 캐릭터 채팅을 장면(Scene) 단위의 웹소설로
                각색합니다. 생성 후 각 장면에 직접 일러스트를 올리거나 Gemini로
                장면 삽화를 생성해 배치할 수 있습니다.
              </p>
              {studio.activeScenario && (
                <div className="rounded-xl border border-sky-400/25 bg-sky-400/10 px-3.5 py-2.5 text-xs text-sky-100">
                  <span className="font-semibold text-sky-300">
                    적용된 에피소드 상황: {studio.activeScenario.title}
                  </span>
                  <p className="mt-0.5 text-slate-300">
                    {studio.activeScenario.hook}
                  </p>
                </div>
              )}
            </div>

            {/* Perspective */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                서술 시점
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    value: "first" as const,
                    title: "1인칭 주인공 시점",
                    desc: "내가 직접 겪는 몰입감",
                  },
                  {
                    value: "third" as const,
                    title: "3인칭 관찰자 시점",
                    desc: "영화처럼 두 사람을 묘사",
                  },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() =>
                      setOptions((o) => ({ ...o, perspective: item.value }))
                    }
                    className={`rounded-xl border p-3 text-left transition ${
                      options.perspective === item.value
                        ? "border-sky-400/60 bg-sky-400/15"
                        : "border-white/10 bg-white/[0.02] hover:border-white/20"
                    }`}
                  >
                    <p className="text-xs font-semibold text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {item.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Style */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                웹소설 문체
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { value: "modern-calm" as const, label: "담백한 현대물" },
                  { value: "lyrical-romance" as const, label: "서정적 로맨스" },
                  { value: "dramatic" as const, label: "긴장감 드라마" },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() =>
                      setOptions((o) => ({ ...o, style: item.value }))
                    }
                    className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                      options.style === item.value
                        ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                        : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Length */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                분량 구성
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { value: "short" as const, label: "짧은 단편 (2~3장면)" },
                  { value: "episode" as const, label: "웹소설 1화 (3~4장면)" },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() =>
                      setOptions((o) => ({ ...o, length: item.value }))
                    }
                    className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                      options.length === item.value
                        ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                        : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={handleGenerateNovel}
              disabled={isGeneratingNovel}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 px-5 py-3.5 text-sm font-semibold text-[#061018] shadow-[0_0_25px_rgba(56,189,248,0.22)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingNovel ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  우리 이야기를 에피소드로 정리하고 있어요…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  에피소드로 읽어보기
                </>
              )}
            </button>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onBackToChat}
                className="flex items-center gap-1.5 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:bg-white/5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                채팅 더 이어가기
              </button>
              <button
                type="button"
                onClick={handleLoadDemoNovel}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-medium text-slate-400 transition hover:border-white/20 hover:bg-white/[0.03] hover:text-slate-200"
              >
                <Eye className="h-3.5 w-3.5" />
                API 키 없이 샘플 웹소설 & 삽화 스튜디오 미리보기
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Studio / Reader Workspace ---
  const theme = READER_THEME_STYLES[readerTheme];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#10141C]/90 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToChat}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            채팅
          </button>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090B0F] p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("studio")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                viewMode === "studio"
                  ? "bg-sky-400/20 text-sky-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              편집 & 일러스트 설정
            </button>
            <button
              type="button"
              onClick={() => setViewMode("reader")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                viewMode === "reader"
                  ? "bg-sky-400/20 text-sky-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              웹소설 리더 미리보기
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeNovel(null)}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5"
            title="옵션을 바꿔 다시 생성"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            다시 각색
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5"
          >
            {copiedMd ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            본문 복사
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/5"
          >
            <FileText className="h-3.5 w-3.5" />
            .md + 이미지 ZIP
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="flex items-center gap-1.5 rounded-lg bg-sky-400 px-3.5 py-1.5 text-xs font-semibold text-[#061018] transition hover:bg-sky-300"
          >
            <Download className="h-3.5 w-3.5" />
            웹소설 HTML 저장
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{error}</span>
        </div>
      )}

      {/* MODE 1: STUDIO EDITOR & ILLUSTRATION SETUP */}
      {viewMode === "studio" && (
        <div className="space-y-6">
          {/* Cover Setup Card */}
          <section className="grid gap-6 rounded-2xl border border-white/10 bg-[#10141C]/90 p-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-4">
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/15 bg-[#090B0F]">
                <img
                  src={novel.cover.imageUrl}
                  alt={novel.seriesTitle}
                  style={{
                    filter: FILTER_META[novel.cover.filter].cssFilter,
                  }}
                  className="h-full w-full object-cover object-top transition-all duration-300"
                />
                <div
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${FILTER_META[novel.cover.filter].overlay}`}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <p className="text-[10px] font-medium tracking-widest text-sky-300">
                    {novel.episodeNumber}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold leading-tight text-white">
                    {novel.seriesTitle}
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    {novel.episodeTitle}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-sky-400/40 hover:text-sky-100">
                  <ImagePlus className="h-3.5 w-3.5" />
                  표지 교체
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleUploadCover}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onChangeNovel({
                      ...novel,
                      cover: { ...novel.cover, imageUrl: characterImageUrl },
                    })
                  }
                  className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-400 transition hover:border-white/20 hover:text-slate-200"
                >
                  원본 복원
                </button>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-8">
              <div>
                <h2 className="text-base font-semibold text-white">
                  작품 표지 & 기본 정보
                </h2>
                <p className="text-xs text-slate-400">
                  웹소설 리더 상단에 표시될 표지 일러스트와 제목을 설정하세요.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-300">
                    작품 제목
                  </label>
                  <input
                    type="text"
                    value={novel.seriesTitle}
                    onChange={(e) =>
                      onChangeNovel({ ...novel, seriesTitle: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F] px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    회차
                  </label>
                  <input
                    type="text"
                    value={novel.episodeNumber}
                    onChange={(e) =>
                      onChangeNovel({ ...novel, episodeNumber: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F] px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  화 소제목
                </label>
                <input
                  type="text"
                  value={novel.episodeTitle}
                  onChange={(e) =>
                    onChangeNovel({ ...novel, episodeTitle: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F] px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  한 줄 줄거리
                </label>
                <textarea
                  rows={2}
                  value={novel.logline}
                  onChange={(e) =>
                    onChangeNovel({ ...novel, logline: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F] px-3.5 py-2 text-sm leading-relaxed text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">
                  표지 색감 필터
                </label>
                <div className="flex flex-wrap gap-2">
                  {ILLUSTRATION_FILTERS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() =>
                        onChangeNovel({
                          ...novel,
                          cover: { ...novel.cover, filter: f },
                        })
                      }
                      className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                        novel.cover.filter === f
                          ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                          : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20"
                      }`}
                    >
                      {FILTER_META[f].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Scene-by-Scene Editor + Illustration Slots */}
          {novel.scenes.map((scene, index) => {
            const isGeneratingThis = generatingSceneId === scene.id;
            const filterInfo = FILTER_META[scene.illustration.filter];
            const matchedCards = matchCardsForScene(scene, studio.cards);
            const orderedIllustratedCards = [
              ...matchedCards.recommended,
              ...matchedCards.manual,
            ];

            const applyCardToScene = (cardId: string) => {
              const card = orderedIllustratedCards.find((c) => c.id === cardId);
              if (card?.image) {
                updateScene(scene.id, (s) => ({
                  ...s,
                  cardId: card.id,
                  illustration: {
                    ...s.illustration,
                    enabled: true,
                    imageUrl: card.image!,
                    caption: card.title,
                    filter: "none",
                  },
                }));
              } else {
                updateScene(scene.id, (s) => ({
                  ...s,
                  cardId: undefined,
                }));
              }
            };

            return (
              <section
                key={scene.id}
                className="space-y-5 rounded-2xl border border-white/10 bg-[#10141C]/90 p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                      SCENE {index + 1}
                    </span>
                    <input
                      type="text"
                      value={scene.subheading}
                      onChange={(e) =>
                        updateScene(scene.id, (s) => ({
                          ...s,
                          subheading: e.target.value,
                        }))
                      }
                      className="bg-transparent text-base font-semibold text-white focus:outline-none"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={scene.illustration.enabled}
                      onChange={(e) =>
                        updateScene(scene.id, (s) => ({
                          ...s,
                          illustration: {
                            ...s.illustration,
                            enabled: e.target.checked,
                          },
                        }))
                      }
                      className="h-4 w-4 accent-sky-400"
                    />
                    이 장면에 삽화 넣기
                  </label>
                </div>

                {/* Illustration Slot Panel */}
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#090B0F]/60 p-3.5 text-xs">
                  {matchedCards.recommended.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-400/10 px-3 py-2 text-sky-100">
                      <span>
                        원문 대화가 겹치는 추천 카드{" "}
                        <b>{matchedCards.recommended.length}건</b>이 있어요.
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {matchedCards.recommended.map((rec) => (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => applyCardToScene(rec.id)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                              scene.cardId === rec.id
                                ? "border-sky-300 bg-sky-400/30 text-white"
                                : "border-sky-400/40 bg-sky-400/15 text-sky-100 hover:bg-sky-400/25"
                            }`}
                          >
                            {scene.cardId === rec.id
                              ? `배치됨 · ${rec.title}`
                              : `바로 배치 · ${rec.title}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <label className="block text-xs text-slate-400">
                    저장한 장면 카드 삽화 연결 (삽화 확정 카드만 표시)
                    <select
                      className="studio-field mt-1.5"
                      value={scene.cardId || ""}
                      onChange={(e) => applyCardToScene(e.target.value)}
                    >
                      <option value="">카드를 선택하세요</option>
                      {matchedCards.recommended.map((c) => (
                        <option key={c.id} value={c.id}>
                          추천(원문 일치) · {c.title}
                        </option>
                      ))}
                      {matchedCards.manual.map((c) => (
                        <option key={c.id} value={c.id}>
                          수동 배치 · {c.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-[11px] text-slate-500">
                    ‘추천’은 이 장면의 원문 메시지 ID와 겹치는 카드이며, ‘수동
                    배치’는 직접 선택한 카드입니다.
                    {matchedCards.textOnlyOverlappingCount > 0 &&
                      ` (삽화가 없는 텍스트 카드 ${matchedCards.textOnlyOverlappingCount}건은 삽화 배치에서 제외됨)`}
                  </p>
                </div>
                {scene.illustration.enabled && (
                  <div className="grid gap-5 rounded-xl border border-white/10 bg-[#090B0F]/80 p-4 lg:grid-cols-12">
                    {/* Preview */}
                    <div className="space-y-2.5 lg:col-span-5">
                      <div
                        className={`relative overflow-hidden rounded-xl border border-white/10 bg-[#11151E] ${ASPECT_CLASS_MAP[scene.illustration.aspectRatio]}`}
                      >
                        {scene.illustration.imageUrl ? (
                          <>
                            <img
                              src={scene.illustration.imageUrl}
                              alt={
                                scene.illustration.caption || scene.subheading
                              }
                              style={{ filter: filterInfo.cssFilter }}
                              className="h-full w-full object-cover object-top transition-all duration-300"
                            />
                            <div
                              className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${filterInfo.overlay}`}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateScene(scene.id, (s) => ({
                                  ...s,
                                  cardId: undefined,
                                  illustration: {
                                    ...s.illustration,
                                    imageUrl: null,
                                  },
                                }))
                              }
                              className="absolute right-2 top-2 rounded-lg border border-white/15 bg-black/65 p-1.5 text-slate-300 backdrop-blur-md hover:text-white"
                              title="삽화 비우기"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 p-4 text-center">
                            <ImagePlus className="h-6 w-6 text-slate-500" />
                            <p className="text-xs text-slate-400">
                              아직 배치된 삽화가 없습니다
                            </p>
                            <p className="text-[11px] text-slate-500">
                              직접 업로드하거나 Gemini AI 삽화를 생성해 보세요
                            </p>
                          </div>
                        )}
                      </div>

                      {/* 3 Illustration Actions */}
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] font-medium text-slate-200 transition hover:border-sky-400/40">
                          <ImagePlus className="h-3.5 w-3.5" />
                          직접 업로드
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) =>
                              handleUploadSceneImage(scene.id, e)
                            }
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateScene(scene.id, (s) => ({
                              ...s,
                              cardId: undefined,
                              illustration: {
                                ...s.illustration,
                                imageUrl: characterImageUrl,
                              },
                            }))
                          }
                          className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] font-medium text-slate-200 transition hover:border-sky-400/40"
                        >
                          <User className="h-3.5 w-3.5" />
                          캐릭터 원본
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isGeneratingThis}
                        onClick={() => handleGenerateSceneIllustration(scene)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-400/90 to-cyan-300/90 px-3 py-2 text-xs font-semibold text-[#061018] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isGeneratingThis ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Gemini가 장면 삽화를 그리는 중...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Gemini AI 장면 삽화 생성 (원본 화풍 유지)
                          </>
                        )}
                      </button>
                    </div>

                    {/* Controls */}
                    <div className="space-y-3.5 lg:col-span-7">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-medium text-slate-400">
                          삽화 캡션 (독자에게 표시)
                        </label>
                        <input
                          type="text"
                          value={scene.illustration.caption}
                          onChange={(e) =>
                            updateScene(scene.id, (s) => ({
                              ...s,
                              illustration: {
                                ...s.illustration,
                                caption: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#10141C] px-3 py-2 text-xs text-slate-100 focus:border-sky-400/50 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-medium text-slate-400">
                          AI 삽화 생성 프롬프트 (수정 후 재생성 가능)
                        </label>
                        <textarea
                          rows={3}
                          value={scene.illustration.imagePrompt}
                          onChange={(e) =>
                            updateScene(scene.id, (s) => ({
                              ...s,
                              illustration: {
                                ...s.illustration,
                                imagePrompt: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#10141C] px-3 py-2 text-xs leading-relaxed text-slate-200 focus:border-sky-400/50 focus:outline-none"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-slate-400">
                            삽화 비율
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {ILLUSTRATION_ASPECTS.map(
                              (aspect: IllustrationAspect) => (
                                <button
                                  key={aspect}
                                  type="button"
                                  onClick={() =>
                                    updateScene(scene.id, (s) => ({
                                      ...s,
                                      illustration: {
                                        ...s.illustration,
                                        aspectRatio: aspect,
                                      },
                                    }))
                                  }
                                  className={`rounded-md border px-2.5 py-1 text-[11px] transition ${
                                    scene.illustration.aspectRatio === aspect
                                      ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                                      : "border-white/10 text-slate-400 hover:border-white/20"
                                  }`}
                                >
                                  {aspect}
                                </button>
                              ),
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-slate-400">
                            장면 색감 필터
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {ILLUSTRATION_FILTERS.map(
                              (f: IllustrationFilter) => (
                                <button
                                  key={f}
                                  type="button"
                                  onClick={() =>
                                    updateScene(scene.id, (s) => ({
                                      ...s,
                                      illustration: {
                                        ...s.illustration,
                                        filter: f,
                                      },
                                    }))
                                  }
                                  className={`rounded-md border px-2 py-1 text-[11px] transition ${
                                    scene.illustration.filter === f
                                      ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                                      : "border-white/10 text-slate-400 hover:border-white/20"
                                  }`}
                                >
                                  {FILTER_META[f].label}
                                </button>
                              ),
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Scene Body Editor */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-400">
                    장면 본문 (빈 줄로 문단을 구분합니다)
                  </label>
                  <textarea
                    rows={Math.max(6, scene.paragraphs.length * 2)}
                    value={scene.paragraphs.join("\n\n")}
                    onChange={(e) =>
                      updateScene(scene.id, (s) => ({
                        ...s,
                        paragraphs: e.target.value
                          .split(/\n{2,}/)
                          .map((p) => p.trim())
                          .filter(Boolean),
                      }))
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F] px-4 py-3 text-sm leading-7 text-slate-100 focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
              </section>
            );
          })}

          {/* Epilogue Teaser + Jump to Reader */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#10141C]/90 p-5">
            <div className="min-w-[260px] flex-1 space-y-1">
              <label className="text-xs font-medium text-slate-400">
                엔딩 여운 / 다음 화 예고
              </label>
              <input
                type="text"
                value={novel.epilogueTeaser}
                onChange={(e) =>
                  onChangeNovel({ ...novel, epilogueTeaser: e.target.value })
                }
                className="w-full rounded-xl border border-white/10 bg-[#090B0F] px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setViewMode("reader")}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 px-6 py-3 text-sm font-semibold text-[#061018] shadow-[0_0_25px_rgba(56,189,248,0.22)] transition hover:brightness-105"
            >
              <BookOpen className="h-4 w-4" />
              완성된 웹소설 리더로 보기
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: WEB NOVEL READER PREVIEW */}
      {viewMode === "reader" && (
        <div
          className={`overflow-hidden rounded-2xl border transition-colors duration-300 ${theme.bg} ${theme.border}`}
        >
          {/* Reader Appearance Controls */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-xs ${theme.card} ${theme.border}`}
          >
            <div className="flex items-center gap-2">
              <span className={theme.muted}>테마</span>
              {(
                [
                  { id: "dark", label: "다크" },
                  { id: "sepia", label: "세피아" },
                  { id: "light", label: "라이트" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReaderTheme(t.id)}
                  className={`rounded-md border px-2.5 py-1 font-medium transition ${
                    readerTheme === t.id
                      ? "border-sky-400 bg-sky-400/15 text-sky-400"
                      : `${theme.border} ${theme.muted}`
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "serif", label: "명조" },
                    { id: "sans", label: "고딕" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReaderFont(f.id)}
                    className={`rounded-md border px-2.5 py-1 transition ${
                      readerFont === f.id
                        ? "border-sky-400 bg-sky-400/15 text-sky-400"
                        : `${theme.border} ${theme.muted}`
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "sm", label: "작게" },
                    { id: "md", label: "보통" },
                    { id: "lg", label: "크게" },
                  ] as const
                ).map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => setReaderSize(sz.id)}
                    className={`rounded-md border px-2 py-1 transition ${
                      readerSize === sz.id
                        ? "border-sky-400 bg-sky-400/15 text-sky-400"
                        : `${theme.border} ${theme.muted}`
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Reader Article Canvas */}
          <article
            className={`mx-auto max-w-2xl px-6 py-12 sm:px-10 sm:py-16 ${
              readerFont === "serif"
                ? "[font-family:'AppleMyungjo','Noto_Serif_KR',Georgia,serif]"
                : ""
            }`}
          >
            {/* Cover Hero */}
            <header className="mb-14 text-center">
              {novel.cover.imageUrl && (
                <div className="relative mx-auto mb-8 aspect-[3/4] max-w-[300px] overflow-hidden rounded-2xl shadow-2xl">
                  <img
                    src={novel.cover.imageUrl}
                    alt={novel.seriesTitle}
                    style={{
                      filter: FILTER_META[novel.cover.filter].cssFilter,
                    }}
                    className="h-full w-full object-cover object-top"
                  />
                  <div
                    className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${FILTER_META[novel.cover.filter].overlay}`}
                  />
                </div>
              )}

              <p className="text-xs font-medium tracking-[0.2em] text-sky-400">
                {novel.seriesTitle}
              </p>
              <h1
                className={`mt-2 text-2xl font-bold tracking-tight sm:text-3xl ${theme.heading}`}
              >
                {novel.episodeNumber}. {novel.episodeTitle}
              </h1>
              <p
                className={`mx-auto mt-3 max-w-lg text-sm leading-relaxed ${theme.muted}`}
              >
                {novel.logline}
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                {novel.tags.map((tag) => (
                  <span
                    key={tag}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] ${theme.border} ${theme.muted}`}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </header>

            {/* Scenes */}
            <div className="space-y-14">
              {novel.scenes.map((scene) => {
                const filterInfo = FILTER_META[scene.illustration.filter];

                return (
                  <section key={scene.id} className="space-y-6">
                    {scene.subheading && (
                      <h2
                        className={`border-b pb-2.5 text-sm font-semibold tracking-wide ${theme.border} ${theme.muted}`}
                      >
                        {scene.subheading}
                      </h2>
                    )}

                    {scene.illustration.enabled &&
                      scene.illustration.imageUrl && (
                        <figure className="my-8 space-y-2.5">
                          <div
                            className={`relative overflow-hidden rounded-xl shadow-lg ${ASPECT_CLASS_MAP[scene.illustration.aspectRatio]}`}
                          >
                            <img
                              src={scene.illustration.imageUrl}
                              alt={
                                scene.illustration.caption || scene.subheading
                              }
                              style={{ filter: filterInfo.cssFilter }}
                              className="h-full w-full object-cover object-top"
                            />
                            <div
                              className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${filterInfo.overlay}`}
                            />
                          </div>
                          {scene.illustration.caption && (
                            <figcaption
                              className={`text-center text-xs italic ${theme.muted}`}
                            >
                              {scene.illustration.caption}
                            </figcaption>
                          )}
                        </figure>
                      )}

                    <div
                      className={`space-y-5 ${READER_SIZE_CLASS[readerSize]}`}
                    >
                      {scene.paragraphs.map((p, i) => {
                        const trimmed = p.trim();
                        const isDialogue =
                          (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
                          (trimmed.startsWith("“") && trimmed.endsWith("”"));
                        return (
                          <p
                            key={i}
                            className={
                              isDialogue
                                ? `font-medium ${theme.dialogue}`
                                : theme.narration
                            }
                          >
                            {p}
                          </p>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {novel.epilogueTeaser && (
              <footer
                className={`mt-16 border-t pt-8 text-center text-sm italic ${theme.border} ${theme.muted}`}
              >
                {novel.epilogueTeaser}
              </footer>
            )}
          </article>
        </div>
      )}
    </div>
  );
}
