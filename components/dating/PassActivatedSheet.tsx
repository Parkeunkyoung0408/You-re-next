"use client";

import { ShimmerButton } from "@/components/ui/magic-ui";
import { SEASON_1_PASS_FEATURES } from "@/lib/seasonPass";

/** 이름 끝 글자 받침 유무에 따라 "과"/"와" */
function withParticle(name: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "와";
  return code % 28 === 0 ? "와" : "과";
}

interface PassActivatedSheetProps {
  /** 결제 전에 고른 상대 (없으면 일반 문구) */
  partnerName?: string | null;
  onClose: () => void;
}

/**
 * 결제 직후 "무엇이 열렸는지"를 한눈에 보여 준다.
 * 2화(6턴) 하나만 산 것처럼 느끼지 않도록 패스 전체 구성과 다음 단계를 함께 안내한다.
 */
export default function PassActivatedSheet({ partnerName, onClose }: PassActivatedSheetProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="시즌 1 올인원 패스가 열렸어요"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md space-y-5 rounded-3xl border border-white/[0.14] bg-[#0D0D12] p-6 shadow-2xl sm:p-7">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#fe8fb5]">결제 완료</p>
          <h2 className="text-xl font-semibold leading-snug tracking-tight text-white">
            시즌 1 올인원 패스가 열렸어요
          </h2>
          <p className="text-xs leading-relaxed text-zinc-400">
            지금부터 아래 콘텐츠를 모두 이용할 수 있어요. 한 번 결제로 계속 소장돼요.
          </p>
        </div>

        <ul className="space-y-2.5 rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4 text-xs leading-relaxed text-zinc-200">
          {SEASON_1_PASS_FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-2.5">
              <span aria-hidden className="mt-0.5 shrink-0 text-[#fe8fb5]">✓</span>
              <span>{f}</span>
            </li>
          ))}
        </ul>

        <ol className="space-y-1.5 text-[11px] leading-relaxed text-zinc-400">
          <li>
            <span className="font-semibold text-zinc-200">1.</span>{" "}
            {partnerName ? `${partnerName}${withParticle(partnerName)}의 2화` : "2화 대면 데이트"}를 시작해요.
          </li>
          <li>
            <span className="font-semibold text-zinc-200">2.</span> 2화를 마치면 3화와 6종 엔딩이 이어져요.
          </li>
          <li>
            <span className="font-semibold text-zinc-200">3.</span> 3화까지 마치면 둘만의 웹소설을 만들 수 있어요.
          </li>
          <li>
            <span className="font-semibold text-zinc-200">+</span> 다른 두 사람의 루트도 언제든 열어 볼 수 있어요.
          </li>
        </ol>

        <ShimmerButton type="button" className="w-full !py-3.5 !text-sm !font-semibold" onClick={onClose}>
          이어서 만나러 가기
        </ShimmerButton>
      </div>
    </div>
  );
}
