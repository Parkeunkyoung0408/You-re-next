"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ensureFreshSession } from "@/lib/authClient";

type State = "confirming" | "done" | "error";

export default function PaySuccessPage() {
  const [state, setState] = useState<State>("confirming");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    // 개발 모드(StrictMode)에서 두 번 실행돼 승인이 중복 요청되지 않도록
    if (started.current) return;
    started.current = true;

    void (async () => {
      const params = new URLSearchParams(window.location.search);
      const paymentKey = params.get("paymentKey");
      const orderId = params.get("orderId");
      const amount = Number(params.get("amount"));

      if (!paymentKey || !orderId || !Number.isFinite(amount)) {
        setState("error");
        setMessage("결제 정보가 올바르지 않아요.");
        return;
      }

      await ensureFreshSession();
      try {
        const res = await fetch("/api/payments/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: "toss", paymentKey, orderId, amount }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "결제 승인에 실패했어요.");
        }
        setState("done");
        setTimeout(() => window.location.replace("/play?pass=activated"), 1500);
      } catch (err) {
        setState("error");
        setMessage(
          err instanceof Error ? err.message : "결제 승인에 실패했어요.",
        );
      }
    })();
  }, []);

  return (
    <main className="ny-app flex min-h-screen items-center justify-center px-4 text-zinc-100">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-white/[0.12] bg-[#0D0D12] p-7 text-center">
        {state === "confirming" && (
          <p className="text-sm text-zinc-300">결제를 확인하는 중이에요…</p>
        )}
        {state === "done" && (
          <>
            <p className="text-lg font-semibold text-white">
              시즌 1 올인원 패스가 열렸어요
            </p>
            <p className="text-xs text-zinc-400">
              잠시 후 블라인드 로비로 이동해요.
            </p>
          </>
        )}
        {state === "error" && (
          <>
            <p className="text-sm font-semibold text-white">
              결제를 완료하지 못했어요
            </p>
            <p className="text-xs leading-relaxed text-zinc-400">{message}</p>
            <p className="text-[11px] leading-relaxed text-zinc-500">
              카드 결제 내역이 남았는데 패스가 열리지 않았다면
              support@nextisyou.kr 로 주문번호와 함께 알려 주세요. 확인 후
              바로 처리해 드릴게요.
            </p>
            <Link href="/play" className="ny-secondary inline-block !text-xs">
              블라인드 로비로 돌아가기
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
