"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import WaitlistLink from "@/components/waitlist/WaitlistLink";
import { ShimmerButton } from "@/components/ui/magic-ui";
import {
  getSignedInEmail,
  isAuthConfigured,
  signInWithKakao,
  signOut,
} from "@/lib/authClient";
import { fetchPassStatus, type PassStatus } from "@/lib/passClient";
import {
  SEASON_1_PASS_FEATURES,
  SEASON_1_PASS_PRODUCT,
} from "@/lib/seasonPass";
import { track } from "@/lib/analytics";
import { requestKakaoPaySeasonPass } from "@/lib/kakaoPayClient";
import { isTossConfigured, requestSeasonPassPayment } from "@/lib/tossClient";

interface SeasonPassModalProps {
  /** 어떤 상대와의 2화를 열려다 막혔는지 (문구용) */
  characterName?: string;
  characterId?: string;
  episode?: number;
  onClose: () => void;
  /** 이미 패스가 있는 것으로 확인되면 호출 (막혔던 동작을 다시 시도) */
  onAlreadyOwned?: () => void;
}

/** 이름 끝 글자 받침 유무에 따라 "과"/"와" */
function withParticle(name: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "와";
  return code % 28 === 0 ? "와" : "과";
}

type Step ="loading" | "login" | "pay" | "owned" | "error";

export default function SeasonPassModal({
  characterName,
  characterId,
  episode,
  onClose,
  onAlreadyOwned,
}: SeasonPassModalProps) {
  const [step, setStep] = useState<Step>("loading");
  const [status, setStatus] = useState<PassStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const s = await fetchPassStatus();
      if (cancelled) return;
      setStatus(s);
      track("paywall_view", {
        character_id: characterId,
        episode,
        state: !s ? "error" : s.hasSeason1Pass ? "owned" : !s.authenticated ? "login" : "pay",
      });
      if (!s) {
        setStep("error");
        setMessage("결제 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      } else if (s.hasSeason1Pass) {
        setStep("owned");
      } else if (!s.authenticated) {
        setStep("login");
      } else {
        setStep("pay");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [characterId, episode]);

  function handleLogin() {
    setBusy(true);
    setMessage("");
    try {
      signInWithKakao("/play?pass=resume");
    } catch (err) {
      setBusy(false);
      setMessage(err instanceof Error ? err.message : "로그인을 시작하지 못했어요.");
    }
  }

  async function handlePay() {
    if (!status?.userId || !agreed) return;
    setBusy(true);
    setMessage("");
    track("begin_checkout", {
      currency: "KRW",
      value: SEASON_1_PASS_PRODUCT.priceKrw,
      payment_type: status.paymentProvider ?? "none",
      items: [{ item_id: SEASON_1_PASS_PRODUCT.code, item_name: SEASON_1_PASS_PRODUCT.name, price: SEASON_1_PASS_PRODUCT.priceKrw, quantity: 1 }],
    });
    try {
      if (status.paymentProvider === "kakaopay") {
        await requestKakaoPaySeasonPass();
        return; // 카카오페이 결제창으로 이동 중이므로 버튼을 계속 잠가 둔다
      }
      await requestSeasonPassPayment({
        userId: status.userId,
        email: getSignedInEmail(),
      });
      setBusy(false);
    } catch (err) {
      setBusy(false);
      // 사용자가 결제창을 닫은 경우도 여기로 온다
      const msg = err instanceof Error ? err.message : "";
      setMessage(
        msg.includes("취소") || msg.toLowerCase().includes("cancel")
          ? "결제를 취소했어요."
          : msg || "결제창을 열지 못했어요.",
      );
    }
  }

  const authReady = isAuthConfigured();
  const payReady =
    status?.paymentProvider === "kakaopay" ||
    (status?.paymentProvider === "toss" && isTossConfigured());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="시즌 1 올인원 패스"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/[0.14] bg-[#0D0D12] p-6 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="닫기"
          className="absolute right-4 top-4 rounded-full px-2 py-1 text-sm text-zinc-500 transition hover:text-white"
        >
          ✕
        </button>

        <div className="space-y-5">
          {/* Hook */}
          <div className="space-y-2 pr-6">
            <p className="text-xs font-semibold text-[#fe8fb5]">
              시즌 1 올인원 패스
            </p>
            <h2 className="text-xl font-semibold leading-snug tracking-tight text-white">
              {characterName
                ? `${characterName}${withParticle(characterName)}의 다음 만남,`
                : "두 사람의 다음 만남,"}
              <br />
              여기서 멈추기엔 아깝잖아요
            </h2>
            <p className="text-xs leading-relaxed text-zinc-400">
              그날 밤 첫 톡의 뒷이야기부터 마지막 엔딩, 둘만의 웹소설까지 한
              번에 열려요.
            </p>
          </div>

          {/* Price */}
          <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4">
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl font-semibold tracking-tight text-white">
                {SEASON_1_PASS_PRODUCT.priceKrw.toLocaleString()}원
              </span>
              <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                시즌 1 패스
              </span>
              <span className="text-xs text-zinc-400">1회 결제 · 구독 아님</span>
            </div>
            <ul className="mt-4 space-y-2 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-zinc-200">
              {SEASON_1_PASS_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#fe8fb5]" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Step body */}
          {step === "loading" && (
            <p className="text-center text-xs text-zinc-400">
              확인하는 중이에요…
            </p>
          )}

          {step === "owned" && (
            <div className="space-y-3 text-center">
              <p className="text-sm font-medium text-white">
                이미 패스를 갖고 계세요.
              </p>
              <ShimmerButton
                type="button"
                className="w-full !py-3.5 !text-sm"
                onClick={() => {
                  onClose();
                  onAlreadyOwned?.();
                }}
              >
                이어서 만나러 가기
              </ShimmerButton>
            </div>
          )}

          {step === "login" && payReady && (
            <div className="space-y-3">
              {!authReady ? (
                <p className="rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2.5 text-xs text-amber-100">
                  로그인 기능이 아직 준비 중이에요.
                </p>
              ) : (
                <>
                  <p className="text-xs text-zinc-300">
                    구매할 패스를 연결할 카카오 계정으로 로그인해 주세요.
                    로그인 후 결제 안내로 돌아와요.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLogin}
                    className="w-full rounded-xl bg-[#FEE500] px-4 py-3 text-sm font-semibold text-[#191919] transition hover:bg-[#ffed4a] disabled:opacity-60"
                  >
                    {busy ? "카카오로 이동 중…" : "카카오 로그인하고 계속하기"}
                  </button>
                  <p className="text-[11px] text-zinc-500">
                    지금까지의 대화 기록은 이 기기에 그대로 남아 있어요.
                  </p>
                </>
              )}
            </div>
          )}

          {(step === "login" || step === "pay") && !payReady && (
            <div className="space-y-3">
              <p className="text-sm text-zinc-300">다음 만남, 곧 열려요. 카카오톡 채널에서 시즌 패스 오픈 소식을 받아보세요.</p>
              <WaitlistLink source="episode2_paywall" characterId={characterId} episode={episode} />
              <p className="text-center text-xs text-zinc-500">아직 결제는 열리지 않았어요. 알림 신청으로 결제되지 않아요.</p>
            </div>
          )}

          {step === "pay" && payReady && (
            <div className="space-y-3">
                <>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-left text-xs leading-relaxed text-zinc-300">
                  <input
                    type="checkbox"
                    checked={agreed}
                    disabled={busy}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-rose-400"
                  />
                  <span>
                    <span className="font-semibold text-rose-200">[필수]</span>{" "}
                    <Link href="/terms" target="_blank" className="underline underline-offset-2 hover:text-white">
                      이용약관 및 환불 규정
                    </Link>
                    ,{" "}
                    <Link href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-white">
                      개인정보처리방침
                    </Link>
                    에 동의하며, 유료 콘텐츠를 열람하면 청약철회가 제한되는 것을
                    확인했습니다.
                  </span>
                </label>
                <ShimmerButton
                  type="button"
                  disabled={busy || !agreed}
                  onClick={() => void handlePay()}
                  className="w-full !py-3.5 !text-sm !font-semibold"
                >
                  {busy
                    ? "결제창 여는 중…"
                    : `${status?.paymentProvider === "kakaopay" ? "카카오페이로 " : ""}${SEASON_1_PASS_PRODUCT.priceKrw.toLocaleString()}원 결제하기`}
                </ShimmerButton>
                </>
              <p className="text-center text-[11px] text-zinc-500">
                {getSignedInEmail() ?? "로그인됨"} ·{" "}
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    setStatus(null);
                    setMessage("");
                    setStep("login");
                  }}
                  className="underline-offset-2 hover:text-white hover:underline"
                >
                  로그아웃
                </button>
              </p>
            </div>
          )}

          {step === "error" && (
            <p className="text-center text-xs text-rose-200">{message}</p>
          )}

          {message && step !== "error" && (
            <p className="text-center text-xs text-rose-200">{message}</p>
          )}

          <p className="text-center text-[11px] leading-relaxed text-zinc-500">
            결제일로부터 7일 이내 유료 콘텐츠 미열람 시 전액 환불 ·{" "}
            <Link href="/terms" className="underline-offset-2 hover:underline">
              이용약관 및 환불 규정
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
