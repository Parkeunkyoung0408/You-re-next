import { NextResponse } from "next/server";
import {
  isPaywallStrict,
  SEASON_1_PASS_PRODUCT,
} from "@/lib/entitlements";
import {
  fetchUserEntitlement,
  getSupabaseUserFromRequest,
  isSupabaseConfigured,
} from "@/lib/supabaseServer";
import { isKakaoPayConfigured } from "@/lib/kakaoPayServer";

/** 결제창에 쓸 PG. 카카오페이 직접 계약을 우선한다. */
function activePaymentProvider(): "kakaopay" | "toss" | null {
  if (isKakaoPayConfigured()) return "kakaopay";
  if (process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim() && process.env.TOSS_SECRET_KEY?.trim()) {
    return "toss";
  }
  return null;
}

export async function GET(request: Request) {
  const configured = isSupabaseConfigured();
  const strict = isPaywallStrict();
  const paymentProvider = activePaymentProvider();

  if (!configured) {
    return NextResponse.json({
      configured: false,
      strict,
      authenticated: false,
      hasSeason1Pass: !strict,
      illustrationCredits: !strict
        ? SEASON_1_PASS_PRODUCT.illustrationCredits
        : 0,
      product: SEASON_1_PASS_PRODUCT,
      paymentProvider,
    });
  }

  const user = await getSupabaseUserFromRequest(request);
  if (!user) {
    return NextResponse.json({
      configured: true,
      strict,
      authenticated: false,
      hasSeason1Pass: false,
      illustrationCredits: 0,
      product: SEASON_1_PASS_PRODUCT,
      paymentProvider,
    });
  }

  const entitlement = await fetchUserEntitlement(user.id);
  return NextResponse.json({
    configured: true,
    strict,
    authenticated: true,
    userId: user.id,
    hasSeason1Pass: Boolean(entitlement?.season_1_pass),
    illustrationCredits: entitlement?.illustration_credits ?? 0,
    grantedAt: entitlement?.granted_at ?? null,
    product: SEASON_1_PASS_PRODUCT,
    paymentProvider,
  });
}
