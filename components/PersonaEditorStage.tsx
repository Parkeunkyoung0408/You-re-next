"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Eye,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { buildChatSystemPrompt, type Persona } from "@/lib/persona";

interface PersonaEditorStageProps {
  persona: Persona;
  imageUrl: string;
  onChangePersona: (next: Persona) => void;
  onBack: () => void;
  onStartChat: () => void;
}

export default function PersonaEditorStage({
  persona,
  imageUrl,
  onChangePersona,
  onBack,
  onStartChat,
}: PersonaEditorStageProps) {
  const [inspectMode, setInspectMode] = useState<"edit" | "json" | "prompt">(
    "edit"
  );
  const [editingVisualCues, setEditingVisualCues] = useState(false);
  const [copied, setCopied] = useState(false);

  const updateVisualCue = <K extends keyof Persona["visualCues"]>(
    key: K,
    value: Persona["visualCues"][K]
  ) => {
    onChangePersona({
      ...persona,
      visualCues: {
        ...persona.visualCues,
        [key]: value,
      },
    });
  };

  const updateCharacter = <K extends keyof Persona["character"]>(
    key: K,
    value: Persona["character"][K]
  ) => {
    onChangePersona({
      ...persona,
      character: {
        ...persona.character,
        [key]: value,
      },
    });
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const jsonOutput = JSON.stringify(persona, null, 2);
  const systemPromptOutput = buildChatSystemPrompt(persona, 35);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-12">
      {/* Left: Portrait + Extracted Visual Cues */}
      <div className="space-y-4 lg:col-span-5">
        <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/15 bg-[#10141C]">
          <img
            src={imageUrl}
            alt={persona.character.name}
            className="h-full w-full object-cover object-top"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#090B0F] via-[#090B0F]/70 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {persona.character.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/15 bg-black/50 px-2.5 py-0.5 text-[11px] text-slate-200 backdrop-blur-md"
                >
                  #{tag}
                </span>
              ))}
            </div>
            <h2 className="text-2xl font-semibold text-white">
              {persona.character.name}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {persona.character.tagline}
            </p>
          </div>
        </div>

        {/* Visual Cues Panel (Fixed Visual Anchor) */}
        <div className="rounded-2xl border border-white/10 bg-[#10141C]/90 p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <Eye className="h-3.5 w-3.5" />
              고정 외형 단서 (Visual Anchor)
            </div>
            <button
              type="button"
              onClick={() => setEditingVisualCues((v) => !v)}
              className="rounded-md border border-white/10 px-2 py-0.5 text-[11px] text-slate-300 hover:border-sky-400/40 hover:text-white"
            >
              {editingVisualCues ? "완료" : "편집"}
            </button>
          </div>
          <p className="mb-3 text-[11px] text-slate-400">
            표정 5종 생성과 카드·웹소설 삽화에 공통 입력으로 고정됩니다.
          </p>
          {editingVisualCues ? (
            <div className="space-y-2.5 text-xs">
              <label className="block">
                <span className="text-slate-400">외형 (헤어·눈매·얼굴)</span>
                <input
                  type="text"
                  value={persona.visualCues.appearance}
                  onChange={(e) => updateVisualCue("appearance", e.target.value)}
                  className="studio-field mt-1 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-slate-400">기본 표정·시선</span>
                <input
                  type="text"
                  value={persona.visualCues.expression}
                  onChange={(e) => updateVisualCue("expression", e.target.value)}
                  className="studio-field mt-1 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-slate-400">시그니처 의상</span>
                <input
                  type="text"
                  value={persona.visualCues.outfit}
                  onChange={(e) => updateVisualCue("outfit", e.target.value)}
                  className="studio-field mt-1 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-slate-400">배경</span>
                <input
                  type="text"
                  value={persona.visualCues.background}
                  onChange={(e) => updateVisualCue("background", e.target.value)}
                  className="studio-field mt-1 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-slate-400">조명·색감</span>
                <input
                  type="text"
                  value={persona.visualCues.lightingMood}
                  onChange={(e) => updateVisualCue("lightingMood", e.target.value)}
                  className="studio-field mt-1 text-xs"
                />
              </label>
            </div>
          ) : (
            <dl className="space-y-2.5 text-xs leading-relaxed">
              <div>
                <dt className="text-slate-500">외형</dt>
                <dd className="text-slate-200">{persona.visualCues.appearance}</dd>
              </div>
              <div>
                <dt className="text-slate-500">표정·시선</dt>
                <dd className="text-slate-200">{persona.visualCues.expression}</dd>
              </div>
              <div>
                <dt className="text-slate-500">의상</dt>
                <dd className="text-slate-200">{persona.visualCues.outfit}</dd>
              </div>
              <div>
                <dt className="text-slate-500">배경·조명</dt>
                <dd className="text-slate-200">
                  {persona.visualCues.background} ·{" "}
                  {persona.visualCues.lightingMood}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      {/* Right: Editable Persona Sheet / JSON / Prompt Inspector */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/10 bg-[#10141C]/90 p-6 backdrop-blur-xl lg:col-span-7 lg:p-8">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-white">
                생성된 캐릭터 페르소나 시트
              </h2>
              <p className="text-xs text-slate-400">
                원하는 대로 다듬은 뒤 바로 대화를 시작할 수 있습니다.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#090B0F] p-1 text-xs">
              <button
                type="button"
                onClick={() => setInspectMode("edit")}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  inspectMode === "edit"
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                편집
              </button>
              <button
                type="button"
                onClick={() => setInspectMode("json")}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
                  inspectMode === "json"
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={() => setInspectMode("prompt")}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
                  inspectMode === "prompt"
                    ? "bg-white/10 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                프롬프트
              </button>
            </div>
          </div>

          {inspectMode === "edit" && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    캐릭터 이름
                  </label>
                  <input
                    type="text"
                    value={persona.character.name}
                    onChange={(e) => updateCharacter("name", e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    연령대 분위기
                  </label>
                  <input
                    type="text"
                    value={persona.character.ageVibe}
                    onChange={(e) => updateCharacter("ageVibe", e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  한 줄 소개
                </label>
                <input
                  type="text"
                  value={persona.character.tagline}
                  onChange={(e) => updateCharacter("tagline", e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    사용자와의 관계
                  </label>
                  <input
                    type="text"
                    value={persona.character.relationship}
                    onChange={(e) =>
                      updateCharacter("relationship", e.target.value)
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    태그 (쉼표로 구분)
                  </label>
                  <input
                    type="text"
                    value={persona.character.tags.join(", ")}
                    onChange={(e) =>
                      updateCharacter(
                        "tags",
                        e.target.value
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean)
                      )
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm text-white focus:border-sky-400/50 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  성격
                </label>
                <textarea
                  rows={2}
                  value={persona.character.personality}
                  onChange={(e) =>
                    updateCharacter("personality", e.target.value)
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm leading-relaxed text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  말투 규칙
                </label>
                <textarea
                  rows={2}
                  value={persona.character.speechStyle}
                  onChange={(e) =>
                    updateCharacter("speechStyle", e.target.value)
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm leading-relaxed text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  세계관·현재 장면
                </label>
                <textarea
                  rows={2}
                  value={persona.character.worldSetting}
                  onChange={(e) =>
                    updateCharacter("worldSetting", e.target.value)
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm leading-relaxed text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  첫 인사 (지문은 *...*, 대사는 &quot;...&quot;)
                </label>
                <textarea
                  rows={2}
                  value={persona.character.firstMessage}
                  onChange={(e) =>
                    updateCharacter("firstMessage", e.target.value)
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F]/80 px-3.5 py-2 text-sm leading-relaxed text-white focus:border-sky-400/50 focus:outline-none"
                />
              </div>
            </div>
          )}

          {inspectMode === "json" && (
            <div className="relative">
              <button
                type="button"
                onClick={() => handleCopy(jsonOutput)}
                className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    JSON 복사
                  </>
                )}
              </button>
              <pre className="max-h-[480px] overflow-auto rounded-xl border border-white/10 bg-[#090B0F] p-4 text-xs leading-relaxed text-sky-100/90">
                {jsonOutput}
              </pre>
            </div>
          )}

          {inspectMode === "prompt" && (
            <div className="relative">
              <button
                type="button"
                onClick={() => handleCopy(systemPromptOutput)}
                className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    프롬프트 복사
                  </>
                )}
              </button>
              <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#090B0F] p-4 text-xs leading-relaxed text-slate-200">
                {systemPromptOutput}
              </pre>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 px-4 py-3 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            이미지 다시 선택
          </button>

          <button
            type="button"
            onClick={onStartChat}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 px-6 py-3 text-sm font-semibold text-[#061018] shadow-[0_0_25px_rgba(56,189,248,0.22)] transition hover:brightness-105 sm:flex-initial"
          >
            <MessageSquare className="h-4 w-4" />
            이 페르소나로 대화 시작하기
          </button>
        </div>
      </div>
    </div>
  );
}
