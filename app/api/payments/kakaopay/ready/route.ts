import { NextResponse } from "next/server";
import { apiError } from "@/lib/aiServer";
import { SEASON_1_PASS_PRODUCT } from "@/lib/entitlements";
import {
  encodePendingCookie,
  isKakaoPayConfigured,
  KAKAOPAY_PENDING_COOKIE,
  KAKAOPAY_PENDING_MAX_AGE_SECONDS,
  kakaoPayReady,
} from "@/lib/kakaoPayServer";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import {
  getSupabaseUserFromRequest,
  isSupabaseConfigured,
} from "@/lib/supabaseServer";

function createOrderId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `s1pass-kp-${Date.now()}-${random}`;
}

/** 카카오페이 결제 준비: tid를 받아 httpOnly 쿠키에 보관하고 결제창 주소를 돌려준다. */
export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(request, {
      bucket: "payments:kakaopay:ready",
      maxRequests: 10,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      return rateLimitExceededResponse(rate.retryAfterSeconds);
    }

    if (!isKakaoPayConfigured() || !isSupabaseConfigured()) {
      return NextResponse.json(
        {
          error: "결제 설정(카카오페이·Supabase)이 아직 연결되지 않았어요.",
          code: "PAYMENT_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const user = await getSupabaseUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        { error: "결제하려면 먼저 로그인해 주세요.", code: "AUTH_REQUIRED" },
        { status: 401 },
      );
    }

    const origin = new URL(request.url).origin;
    const orderId = createOrderId();
    const result = await kakaoPayReady({
      orderId,
      userId: user.id,
      itemName: SEASON_1_PASS_PRODUCT.name,
      amount: SEASON_1_PASS_PRODUCT.priceKrw,
      approvalUrl: `${origin}/pay/success`,
      cancelUrl: `${origin}/pay/fail?code=PAY_PROCESS_CANCELED`,
      failUrl: `${origin}/pay/fail`,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: "카카오페이 결제창을 열지 못했어요. 잠시 후 다시 시도해 주세요.",
          code: "KAKAOPAY_READY_FAILED",
        },
        { status: 502 },
      );
    }

    const response = NextResponse.json({
      ok: true,
      pcUrl: result.data.next_redirect_pc_url,
      mobileUrl: result.data.next_redirect_mobile_url,
    });
    response.cookies.set(
      KAKAOPAY_PENDING_COOKIE,
      encodePendingCookie({ tid: result.data.tid, orderId }),
      {
        httpOnly: true,
        sameSite: "lax", // 카카오페이 → approval_url 최상위 이동 때 전송돼야 함
        secure: origin.startsWith("https://"),
        path: "/",
        maxAge: KAKAOPAY_PENDING_MAX_AGE_SECONDS,
      },
    );
    return response;
  } catch (error) {
    console.error("[/api/payments/kakaopay/ready] Error:", error);
    return apiError(error);
  }
}
