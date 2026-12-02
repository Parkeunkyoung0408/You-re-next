"use client";

import { getCharacterById, getEpisodeScenario } from "@/lib/dating/characters";
import {
  BorderBeam,
  ShimmerButton,
} from "@/components/ui/magic-ui";
import type { RivalPingEvent } from "@/lib/dating/types";

interface RivalPingOverlayProps {
  ping: RivalPingEvent;
  switching: boolean;
  onAcceptSwitch: () => void;
  onStayWithCurrent: () => void;
}

export default function RivalPingOverlay({
  ping,
  switching,
  onAcceptSwitch,
  onStayWithCurrent,
}: RivalPingOverlayProps) {
  const rival = getCharacterById(ping.rivalCharacterId);
  const ep2 = rival ? getEpisodeScenario(rival, 2) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-lg"
      role="dialog"
      aria-modal="true"
      aria-label={`${ping.rivalCharacterName}의 비밀 메시지`}
    >
      <div className="relative w-full max-w-[440px] overflow-hidden rounded-3xl border border-amber-300/30 bg-zinc-950 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.8)]">
        <BorderBeam
          size={200}
          duration={8}
          colorFrom="#ffaa40"
          colorTo="#fe8fb5"
        />

        <div className="relative z-10 space-y-4">
          {/* Secret DM Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-400/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
              SECRET MESSAGE
            </span>
            <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-[10px] text-zinc-400">
              시즌 1회 한정 갈아타기
            </span>
          </div>

          {/* Sender Profile */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-black/50 p-3.5">
            {rival && (
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-amber-300/35 bg-zinc-900 shadow-lg">
                <img
                  src={rival.portraitUrl}
                  alt={rival.name}
                  onError={(e) => {
                    e.currentTarget.src = rival.fallbackPortraitUrl;
                  }}
                  className="h-full w-full object-cover object-top"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold tracking-tight text-white">
                  {ping.rivalCharacterName}
                </h3>
                <span className="font-mono text-[11px] text-zinc-500">
                  {ping.sentTime}
                </span>
              </div>
              {rival && (
                <p className="text-xs text-zinc-300">
                  {rival.age}세 · {rival.job}
                </p>
              )}
              <p className="mt-0.5 text-[11px] text-amber-200/85">
                {ping.fromPartnerName}과(와)의 2화 도중, 비밀 메시지가 도착했어요
              </p>
            </div>
          </div>

          {/* Temptation Message Bubble */}
          <div className="rounded-2xl rounded-tl-sm border border-white/[0.1] bg-zinc-900/90 p-4 shadow-lg">
            <p className="text-sm leading-relaxed text-zinc-100">
              “{ping.message}”
            </p>
          </div>

          {ep2 && (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[11px] text-zinc-300">
              갈아타면 바로{" "}
              <strong className="font-medium text-white">
                {ping.rivalCharacterName} EP.02 「{ep2.title}」
              </strong>
              로 이동합니다.
            </div>
          )}

          {/* Notice */}
          <p className="text-center text-[11px] leading-relaxed text-zinc-400">
            갈아타기를 선택하면{" "}
            <strong className="text-zinc-200">{ping.fromPartnerName}</strong>
            과의 이번 시즌 인연은 즉시 종료되며, 갈아타기는 시즌당{" "}
            <strong className="text-amber-200">딱 한 번</strong>만 가능합니다.
          </p>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <ShimmerButton
              type="button"
              disabled={switching}
              onClick={onAcceptSwitch}
              shimmerColor="#ffaa40"
              className="w-full py-3.5 text-sm"
            >
              {switching
                ? `${ping.rivalCharacterName}에게 가는 중...`
                : `${ping.rivalCharacterName}에게 갈아타기 (2화 시작)`}
            </ShimmerButton>

            <button
              type="button"
              disabled={switching}
              onClick={onStayWithCurrent}
              className="ny-secondary w-full py-3 text-xs"
            >
              흔들리지 않고 {ping.fromPartnerName}과 계속 대화하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
