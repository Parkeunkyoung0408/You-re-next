"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { completeLoginFromUrl } from "@/lib/authClient";

function safeNextPath(raw: string | null): string {
  // 외부 주소로 튕겨나가지 않도록 같은 사이트 경로만 허용
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/play";
  return raw;
}

export default function AuthCallbackPage() {
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        await completeLoginFromUrl();
        const next = safeNextPath(
          new URLSearchParams(window.location.search).get("next"),
        );
        window.location.replace(next);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "로그인을 완료하지 못했어요.",
        );
      }
    })();
  }, []);

  return (
    <main className="ny-app flex min-h-screen items-center justify-center px-4 text-zinc-100">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-white/[0.12] bg-[#0D0D12] p-7 text-center">
        {error ? (
          <>
            <p className="text-sm font-semibold text-white">로그인 실패</p>
            <p className="text-xs leading-relaxed text-zinc-400">{error}</p>
            <Link href="/play" className="ny-secondary inline-block !text-xs">
              블라인드 로비로 돌아가기
            </Link>
          </>
        ) : (
          <p className="text-sm text-zinc-300">로그인하는 중이에요…</p>
        )}
      </div>
    </main>
  );
}
