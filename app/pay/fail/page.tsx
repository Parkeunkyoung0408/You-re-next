"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function PayFailPage() {
  const [message, setMessage] = useState("");
  const [canceled, setCanceled] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") || "";
    setCanceled(code === "PAY_PROCESS_CANCELED");
    setMessage(params.get("message") || "");
  }, []);

  return (
    <main className="ny-app flex min-h-screen items-center justify-center px-4 text-zinc-100">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-white/[0.12] bg-[#0D0D12] p-7 text-center">
        <p className="text-sm font-semibold text-white">
          {canceled ? "결제를 취소했어요" : "결제가 완료되지 않았어요"}
        </p>
        {!canceled && message && (
          <p className="text-xs leading-relaxed text-zinc-400">{message}</p>
        )}
        <p className="text-xs text-zinc-500">
          결제된 금액은 없어요. 언제든 다시 시도할 수 있어요.
        </p>
        <Link href="/play" className="ny-secondary inline-block !text-xs">
          블라인드 로비로 돌아가기
        </Link>
      </div>
    </main>
  );
}
