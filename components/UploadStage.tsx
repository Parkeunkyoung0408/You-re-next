"use client";

import { useRef, useState, type DragEvent, type ChangeEvent } from "react";
import {
  ImagePlus,
  Sparkles,
  Wand2,
  Eye,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import type { Persona, PersonaHints } from "@/lib/persona";
import { DEMO_SAMPLE_PERSONA } from "@/lib/persona";
import { resizeImageForApi } from "@/lib/imageResize";
import { validateClientImageFile } from "@/lib/mediaAssets";

const TONE_OPTIONS = [
  { label: "자동 추천", value: "" },
  { label: "편안한 반말", value: "편안하고 담백한 반말" },
  { label: "차분한 존댓말", value: "차분하고 예의 바른 존댓말" },
  { label: "시크·무심", value: "말수가 적고 무심하지만 여운 있는 말투" },
  { label: "능글·장난기", value: "여유롭고 살짝 장난기 섞인 말투" },
];

const GENRE_OPTIONS = [
  { label: "자동 추천", value: "" },
  { label: "현대 일상·학원", value: "현대 일상·학원물" },
  { label: "로맨스 드라마", value: "감성적인 로맨스 드라마" },
  { label: "다크 판타지", value: "어둡고 몽환적인 판타지" },
  { label: "도시 미스터리", value: "긴장감 있는 현대 미스터리" },
];

interface UploadStageProps {
  onPersonaReady: (
    persona: Persona,
    imagePreviewUrl: string,
    options?: { isDemo?: boolean },
  ) => void | Promise<void>;
}

export default function UploadStage({ onPersonaReady }: UploadStageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [hints, setHints] = useState<PersonaHints>({
    tone: "",
    genre: "",
    relationship: "",
    extra: "",
  });

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectFile = async (file: File) => {
    try {
      await validateClientImageFile(file);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "PNG, JPG, WebP(10MB·2천만 픽셀 이하) 이미지만 업로드할 수 있습니다.",
      );
      return;
    }
    setError(null);
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleSelectFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleSelectFile(file);
  };

  const handleClearImage = () => {
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleLoadSampleImage = async () => {
    try {
      setError(null);
      const res = await fetch("/sample-character.webp");
      if (!res.ok) throw new Error("샘플 이미지를 불러오지 못했습니다.");
      const blob = await res.blob();
      const file = new File([blob], "sample-character.webp", {
        type: blob.type || "image/webp",
      });
      handleSelectFile(file);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "샘플 이미지를 불러오는 중 오류가 발생했습니다."
      );
    }
  };

  const handleAnalyze = async () => {
    if (!selectedFile || !previewUrl) {
      setError("먼저 캐릭터 일러스트 이미지를 업로드해 주세요.");
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const optimizedFile = await resizeImageForApi(selectedFile, 1024);
      const formData = new FormData();
      formData.append("image", optimizedFile);
      if (hints.tone) formData.append("tone", hints.tone);
      if (hints.genre) formData.append("genre", hints.genre);
      if (hints.relationship) formData.append("relationship", hints.relationship);
      if (hints.extra) formData.append("extra", hints.extra);

      const res = await fetch("/api/persona", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "캐릭터 분석에 실패했습니다.");
      }

      await onPersonaReady(data.persona, previewUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "분석 중 알 수 없는 오류가 발생했습니다."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePreviewDemo = async () => {
    setIsAnalyzing(true);
    try {
      await onPersonaReady(DEMO_SAMPLE_PERSONA, "/sample-character.webp", {
        isDemo: true,
      });
    } catch {
      setError("캐릭터를 불러오지 못했어요. 다시 시도해 주세요.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-12">
      {/* Left: Portrait Dropzone */}
      <div className="lg:col-span-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`group relative aspect-[3/4] w-full overflow-hidden rounded-2xl border transition-all duration-300 ${
            isDragging
              ? "border-sky-400 bg-sky-400/10 shadow-[0_0_40px_rgba(56,189,248,0.18)]"
              : previewUrl
                ? "border-white/15 bg-[#10141C]"
                : "border-dashed border-white/15 bg-[#10141C]/80 hover:border-white/30"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleInputChange}
            className="hidden"
          />

          {previewUrl ? (
            <>
              <img
                src={previewUrl}
                alt="업로드된 캐릭터 일러스트"
                className="h-full w-full object-cover object-top"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#090B0F] via-[#090B0F]/45 to-transparent" />
              <button
                type="button"
                onClick={handleClearImage}
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-slate-200 backdrop-blur-md transition hover:bg-black/80 hover:text-white"
                title="이미지 제거"
              >
                <X className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-4 right-4 rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition hover:bg-black/80"
              >
                다른 이미지 선택
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-sky-300 transition group-hover:scale-105 group-hover:border-sky-400/30">
                <ImagePlus className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-base font-medium text-slate-100">
                  캐릭터 일러스트를 올려주세요
                </p>
                <p className="text-xs leading-relaxed text-slate-400">
                  드래그 앤 드롭하거나 클릭해서 선택하세요
                  <br />
                  PNG · JPG · WebP (자동 리사이즈 지원)
                </p>
              </div>
            </button>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleLoadSampleImage}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:border-sky-400/30 hover:bg-sky-400/10 hover:text-sky-200"
          >
            <Sparkles className="h-3.5 w-3.5" />
            샘플 일러스트 불러오기
          </button>
        </div>
      </div>

      {/* Right: Concept Hints & Action */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/10 bg-[#10141C]/90 p-6 backdrop-blur-xl lg:col-span-7 lg:p-8">
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-[11px] font-medium tracking-wide text-sky-200">
              <Wand2 className="h-3 w-3" />
              어떤 이야기가 시작될까요?
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              내 캐릭터의 다음 말이 궁금하다면
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              이미지 한 장으로 캐릭터와 만나보세요. 설정은 대화하며 다듬고,
              마음에 드는 순간은 가볍게 남길 수 있어요.
            </p>
          </div>

          <details className="rounded-xl border border-white/10 p-4">
            <summary className="cursor-pointer text-sm text-slate-300">떠올려 둔 설정이 있나요? <span className="text-xs text-slate-500">선택</span></summary>
            <div className="mt-4 space-y-5">
          {/* Tone Presets */}
          <div className="space-y-2.5">
            <label className="text-xs font-medium text-slate-300">
              선호 말투 <span className="text-slate-500">(선택)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {TONE_OPTIONS.map((opt) => {
                const active = hints.tone === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setHints((h) => ({ ...h, tone: opt.value }))}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                        : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Genre Presets */}
          <div className="space-y-2.5">
            <label className="text-xs font-medium text-slate-300">
              장르·분위기 <span className="text-slate-500">(선택)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {GENRE_OPTIONS.map((opt) => {
                const active = hints.genre === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() =>
                      setHints((h) => ({ ...h, genre: opt.value }))
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-sky-400/60 bg-sky-400/15 text-sky-100"
                        : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Relationship & Extra */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                사용자와의 관계 <span className="text-slate-500">(선택)</span>
              </label>
              <input
                type="text"
                value={hints.relationship || ""}
                onChange={(e) =>
                  setHints((h) => ({ ...h, relationship: e.target.value }))
                }
                placeholder="예: 오랜 소꿉친구, 같은 반 짝꿍"
                className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                추가 컨셉 힌트 <span className="text-slate-500">(선택)</span>
              </label>
              <input
                type="text"
                value={hints.extra || ""}
                onChange={(e) =>
                  setHints((h) => ({ ...h, extra: e.target.value }))
                }
                placeholder="예: 겉으론 무심하지만 은근 다정함"
                className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
              />
            </div>
          </div>

          </div></details>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-white/10 pt-5">
          <p className="text-xs leading-relaxed text-slate-400">표정 준비나 상세 설정 없이 시작할 수 있어요. 업로드한 이미지는 캐릭터 생성을 위해 외부 AI로 전송됩니다.</p>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isAnalyzing || !selectedFile}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 px-5 py-3.5 text-sm font-semibold text-[#061018] shadow-[0_0_25px_rgba(56,189,248,0.22)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                캐릭터와 만날 준비를 하고 있어요…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                이 캐릭터와 만나기
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePreviewDemo}
            disabled={isAnalyzing}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-transparent px-4 py-2.5 text-xs font-medium text-slate-400 transition hover:border-white/20 hover:bg-white/[0.03] hover:text-slate-200"
          >
            <Eye className="h-3.5 w-3.5" />
            이미지 없이 샘플 캐릭터 만나기
          </button>
          <p className="text-xs text-slate-500">샘플의 첫 인사는 바로 볼 수 있어요. 이후 AI 대화에는 서버의 API 연결이 필요해요.</p>
        </div>
      </div>
    </div>
  );
}
