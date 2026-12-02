"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShimmerButton } from "@/components/ui/magic-ui";
import {
  getSignedInEmail,
  isAuthConfigured,
  sendLoginLink,
  signOut,
} from "@/lib/authClient";
import { fetchPassStatus, type PassStatus } from "@/lib/passClient";
import {
  SEASON_1_PASS_FEATURES,
  SEASON_1_PASS_PRODUCT,
} from "@/lib/seasonPass";
import { isTossConfigured, requestSeasonPassPayment } from "@/lib/tossClient";

interface SeasonPassModalProps {
  /** 어떤 상대와의 2화를 열려다 막혔는지 (문구용) */
  characterName?: string;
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

type Step ="loading" | "login" | "link_sent" | "pay" | "owned" | "error";

export default function SeasonPassModal({
  characterName,
  onClose,
  onAlreadyOwned,
}: SeasonPassModalProps) {
  const [step, setStep] = useState<Step>("loading");
  const [status, setStatus] = useState<PassStatus | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const s = await fetchPassStatus();
      if (cancelled) return;
      setStatus(s);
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
  }, []);

  async function handleSendLink() {
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setMessage("이메일 주소를 확인해 주세요.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await sendLoginLink(trimmed, "/play?pass=resume");
      setStep("link_sent");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "메일을 보내지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePay() {
    if (!status?.userId) return;
    setBusy(true);
    setMessage("");
    try {
      await requestSeasonPassPayment({
        userId: status.userId,
        email: getSignedInEmail(),
      });
    } catch (err) {
      // 사용자가 결제창을 닫은 경우도 여기로 온다
      const msg = err instanceof Error ? err.message : "";
      setMessage(
        msg.includes("취소") || msg.toLowerCase().includes("cancel")
          ? "결제를 취소했어요."
          : msg || "결제창을 열지 못했어요.",
      );
    } finally {
      setBusy(false);
    }
  }

  const authReady = isAuthConfigured();
  const payReady = isTossConfigured();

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
              <span className="text-sm text-zinc-500 line-through">
                {SEASON_1_PASS_PRODUCT.originalPriceKrw.toLocaleString()}원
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

          {step === "login" && (
            <div className="space-y-3">
              {!authReady ? (
                <p className="rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2.5 text-xs text-amber-100">
                  로그인 기능이 아직 준비 중이에요.
                </p>
              ) : (
                <>
                  <p className="text-xs text-zinc-300">
                    구매한 패스를 안전하게 보관하려면 이메일로 로그인해 주세요.
                    비밀번호 없이, 메일로 온 링크만 누르면 돼요.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSendLink();
                    }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="ny-primary shrink-0 !px-4 !py-3 !text-sm"
                    >
                      {busy ? "보내는 중…" : "로그인 링크 받기"}
                    </button>
                  </form>
                  <p className="text-[11px] text-zinc-500">
                    지금까지의 대화 기록은 이 기기에 그대로 남아 있어요.
                  </p>
                </>
              )}
            </div>
          )}

          {step === "link_sent" && (
            <div className="space-y-2 rounded-2xl border border-[#fe8fb5]/25 bg-[#fe8fb5]/[0.06] p-4 text-center">
              <p className="text-sm font-semibold text-white">
                메일함을 확인해 주세요
              </p>
              <p className="text-xs leading-relaxed text-zinc-300">
                <span className="font-medium text-white">{email.trim()}</span>
                으로 로그인 링크를 보냈어요. 링크를 누르면 이 화면으로 돌아와
                바로 결제할 수 있어요.
              </p>
              <button
                type="button"
                onClick={() => setStep("login")}
                className="text-[11px] text-zinc-400 underline-offset-2 hover:text-white hover:underline"
              >
                다른 이메일로 받기
              </button>
            </div>
          )}

          {step === "pay" && (
            <div className="space-y-3">
              {!payReady ? (
                <p className="rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2.5 text-xs text-amber-100">
                  결제는 정식 오픈 시 열려요. 조금만 기다려 주세요.
                </p>
              ) : (
                <ShimmerButton
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePay()}
                  className="w-full !py-3.5 !text-sm !font-semibold"
                >
                  {busy
                    ? "결제창 여는 중…"
                    : `${SEASON_1_PASS_PRODUCT.priceKrw.toLocaleString()}원 결제하고 이어가기`}
                </ShimmerButton>
              )}
              <p className="text-center text-[11px] text-zinc-500">
                {getSignedInEmail() ?? "로그인됨"} ·{" "}
                <button
                  type="button"
                  onClick={() => {
                    signOut();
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
