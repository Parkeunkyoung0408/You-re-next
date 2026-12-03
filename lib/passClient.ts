"use client";

import { ensureFreshSession } from "./authClient";

export interface PassStatus {
  /** Supabase가 연결되어 있는지 (false면 로컬 미리보기 모드) */
  configured: boolean;
  /** 서버가 유료 콘텐츠를 실제로 막고 있는지 */
  strict: boolean;
  authenticated: boolean;
  hasSeason1Pass: boolean;
  userId: string | null;
  /** 결제창에 쓸 PG (null이면 결제 미연결) */
  paymentProvider: "kakaopay" | "toss" | null;
}

/** 현재 사용자의 시즌 패스 보유 여부. 네트워크 오류 시 null. */
export async function fetchPassStatus(): Promise<PassStatus | null> {
  await ensureFreshSession();
  try {
    const res = await fetch("/api/entitlements", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<PassStatus>;
    return {
      configured: Boolean(data.configured),
      strict: Boolean(data.strict),
      authenticated: Boolean(data.authenticated),
      hasSeason1Pass: Boolean(data.hasSeason1Pass),
      userId: data.userId ?? null,
      paymentProvider:
        data.paymentProvider === "kakaopay" || data.paymentProvider === "toss"
          ? data.paymentProvider
          : null,
    };
  } catch {
    return null;
  }
}

/** API 응답이 "로그인 필요" 또는 "결제 필요"인지 */
export function isPaywallResponse(data: unknown): boolean {
  const code = (data as { code?: string } | null)?.code;
  return code === "PAYMENT_REQUIRED" || code === "AUTH_REQUIRED";
}
