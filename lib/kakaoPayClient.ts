"use client";

import { ensureFreshSession } from "./authClient";

/** 서버에서 카카오페이 결제를 준비하고 카카오페이 결제창으로 이동한다. */
export async function requestKakaoPaySeasonPass(): Promise<void> {
  await ensureFreshSession();
  const res = await fetch("/api/payments/kakaopay/ready", { method: "POST" });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    pcUrl?: string;
    mobileUrl?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "카카오페이 결제창을 열지 못했어요.");
  }
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const url = isMobile ? data.mobileUrl : data.pcUrl;
  if (!url) throw new Error("카카오페이 결제창 주소를 받지 못했어요.");
  window.location.href = url;
}
