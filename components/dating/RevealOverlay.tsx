"use client";

import { useEffect, useState } from "react";
import {
  AnimatedGradientText,
  BorderBeam,
  ShimmerButton,
} from "@/components/ui/magic-ui";
import type { DatingCharacter, EndingType } from "@/lib/dating/types";

interface RevealOverlayProps {
  character: DatingCharacter;
  endingType: EndingType;
  onContinueToCard: () => void;
}

export default function RevealOverlay({
  character,
  endingType,
  onContinueToCard,
}: RevealOverlayProps) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setRevealed(true);
      return;
    }
    const timer = setTimeout(() => setRevealed(true), 450);
    return () => clearTimeout(timer);
  }, []);

  const isEarlyMatch = endingType === "EARLY_MATCH";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label={`${character.name} 비주얼 공개`}
    >
      <div className="relative max-h-[94vh] w-full max-w-[440px] overflow-y-auto rounded-3xl border border-white/[0.14] bg-zinc-950 p-5 text-center shadow-[0_28px_90px_rgba(0,0,0,0.85)]">
        <BorderBeam
          size={200}
          duration={9}
          colorFrom="#ffaa40"
          colorTo="#fe8fb5"
        />

        {/* Top Reveal Badge */}
        <div className="relative z-10 mb-4 flex items-center justify-center">
          <span
            className={`inline-block rounded-full px-3.5 py-1 font-mono text-[10px] font-bold tracking-wider ${
              isEarlyMatch
                ? "bg-amber-300 text-zinc-950"
                : "bg-white text-zinc-950"
            }`}
          >
            {isEarlyMatch
              ? "FIRST MOVE · 히든 엔딩 비주얼 공개"
              : "FIRST REVEAL · 블라인드 매칭 성공"}
          </span>
        </div>

        {/* Blur-to-Clear Portrait Reveal Stage */}
        <div className="relative z-10 mx-auto overflow-hidden rounded-2xl border border-white/[0.14] bg-zinc-900 shadow-2xl">
          <div className="aspect-[3/4] w-full overflow-hidden">
            <img
              src={character.portraitUrl}
              alt={`${character.name} 정식 비주얼`}
              onError={(e) => {
                e.currentTarget.src = character.fallbackPortraitUrl;
              }}
              className={`h-full w-full object-cover object-top transition-all duration-[1800ms] ease-out ${
                revealed
                  ? "scale-100 blur-0 brightness-100"
                  : "scale-110 blur-[28px] brightness-[0.35]"
              }`}
            />
          </div>

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-transparent" />

          {!revealed && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/30">
              <span className="h-2 w-2 rounded-full bg-[#fe8fb5] animate-ping" />
              <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-zinc-200">
                REVEALING...
              </p>
            </div>
          )}

          <div
            className={`absolute bottom-4 left-4 right-4 text-left transition-all duration-700 ${
              revealed
                ? "translate-y-0 opacity-100"
                : "translate-y-3 opacity-0"
            }`}
          >
            <div className="flex items-baseline gap-2">
              <h2 className="text-3xl font-semibold tracking-tight text-white">
                <AnimatedGradientText>{character.name}</AnimatedGradientText>
              </h2>
              <span className="text-xs text-zinc-300">
                {character.age}세 · {character.mbti}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-300">{character.job}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {character.keywords.map((kw) => (
                <span
                  key={kw}
                  className="rounded-full border border-white/15 bg-black/60 px-2.5 py-0.5 text-[10px] text-zinc-200 backdrop-blur-sm"
                >
                  {kw}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* First Face-to-Face Greeting */}
        <div
          className={`relative z-10 mt-4 space-y-3 transition-all delay-300 duration-700 ${
            revealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
          }`}
        >
          <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4">
            <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#fe8fb5]">
              FIRST GREETING · 첫 대면 인사
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-100">
              “{character.revealGreeting}”
            </p>
          </div>

          <p className="text-[11px] text-zinc-400">
            {character.revealVisualNote}
          </p>

          <ShimmerButton
            type="button"
            onClick={onContinueToCard}
            className="w-full py-3.5 text-sm"
          >
            속마음 결과 카드 확인하기
          </ShimmerButton>
        </div>
      </div>
    </div>
  );
}
