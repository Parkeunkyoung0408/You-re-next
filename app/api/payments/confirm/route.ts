import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, readRequest } from "@/lib/aiServer";
import { SEASON_1_PASS_PRODUCT } from "@/lib/entitlements";
import {
  KAKAOPAY_PENDING_COOKIE,
  kakaoPayApprove,
  readPendingCookie,
} from "@/lib/kakaoPayServer";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import {
  getSupabaseUserFromRequest,
  grantSeason1PassEntitlement,
  isSupabaseConfigured,
  recordVerifiedPayment,
} from "@/lib/supabaseServer";

const ConfirmPaymentSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.enum(["toss", "portone"]),
    paymentKey: z.string().min(4).max(200),
    orderId: z.string().min(4).max(120),
    amount: z.number().int().positive(),
  }),
  z.object({
    provider: z.literal("kakaopay"),
    pgToken: z.string().min(4).max(200),
  }),
]);

type VerifiedPayment = { orderId: string; paymentKey: string };

async function verifyTossPayment(params: {
  paymentKey: string;
  orderId: string;
  amount: number;
}): Promise<boolean> {
  const secretKey = process.env.TOSS_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("TOSS_SECRET_KEY 환경변수가 설정되지 않았습니다.");
  }
  const basic = Buffer.from(`${secretKey}:`).toString("base64");
  const res = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      paymentKey: params.paymentKey,
      orderId: params.orderId,
      amount: params.amount,
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { status?: string; totalAmount?: number };
  return (
    data.status === "DONE" &&
    data.totalAmount === SEASON_1_PASS_PRODUCT.priceKrw
  );
}

async function verifyPortOnePayment(params: {
  paymentKey: string;
  amount: number;
}): Promise<boolean> {
  const apiSecret = process.env.PORTONE_API_SECRET?.trim();
  if (!apiSecret) {
    throw new Error("PORTONE_API_SECRET 환경변수가 설정되지 않았습니다.");
  }
  const res = await fetch(
    `https://api.portone.io/payments/${encodeURIComponent(params.paymentKey)}`,
    {
      method: "GET",
      headers: {
        Authorization: `PortOne ${apiSecret}`,
      },
      cache: "no-store",
    },
  );
  if (!res.ok) return false;
  const data = (await res.json()) as {
    status?: string;
    amount?: { total?: number };
  };
  return (
    data.status === "PAID" &&
    data.amount?.total === SEASON_1_PASS_PRODUCT.priceKrw
  );
}

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit(request, {
      bucket: "payments:confirm",
      maxRequests: 10,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      return rateLimitExceededResponse(rate.retryAfterSeconds);
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          error:
            "결제 승인을 처리하려면 Supabase 환경변수(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY)가 필요합니다.",
          code: "SUPABASE_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const user = await getSupabaseUserFromRequest(request);
    if (!user) {
      return NextResponse.json(
        {
          error: "결제를 완료하려면 먼저 로그인해 주세요.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 },
      );
    }

    const rawBody = await readRequest(request, 32 * 1024);
    const parsed = ConfirmPaymentSchema.parse(rawBody);

    let verifiedPayment: VerifiedPayment | null = null;
    let clearKakaoCookie = false;

    if (parsed.provider === "kakaopay") {
      // tid·주문번호는 결제 준비 때 서버가 심어 둔 httpOnly 쿠키에서만 읽는다
      const pending = readPendingCookie(request);
      if (!pending) {
        return NextResponse.json(
          {
            error: "결제 시간이 지났거나 다른 브라우저에서 결제했어요. 처음부터 다시 시도해 주세요.",
            code: "KAKAOPAY_SESSION_MISSING",
          },
          { status: 400 },
        );
      }
      clearKakaoCookie = true;
      const approved = await kakaoPayApprove({
        tid: pending.tid,
        orderId: pending.orderId,
        userId: user.id,
        pgToken: parsed.pgToken,
      });
      if (
        approved.ok &&
        approved.data.amount?.total === SEASON_1_PASS_PRODUCT.priceKrw
      ) {
        verifiedPayment = { orderId: pending.orderId, paymentKey: pending.tid };
      }
    } else {
      // Server-authoritative price tamper check
      if (parsed.amount !== SEASON_1_PASS_PRODUCT.priceKrw) {
        return NextResponse.json(
          {
            error: "결제 금액이 상품 정가(3,900원)와 일치하지 않습니다.",
            code: "AMOUNT_MISMATCH",
          },
          { status: 400 },
        );
      }
      const ok =
        parsed.provider === "toss"
          ? await verifyTossPayment(parsed)
          : await verifyPortOnePayment(parsed);
      if (ok) {
        verifiedPayment = { orderId: parsed.orderId, paymentKey: parsed.paymentKey };
      }
    }

    if (!verifiedPayment) {
      const failed = NextResponse.json(
        {
          error: "PG사 결제 승인 검증에 실패했습니다. 다시 확인해 주세요.",
          code: "PAYMENT_VERIFICATION_FAILED",
        },
        { status: 402 },
      );
      if (clearKakaoCookie) failed.cookies.delete(KAKAOPAY_PENDING_COOKIE);
      return failed;
    }

    await recordVerifiedPayment({
      orderId: verifiedPayment.orderId,
      userId: user.id,
      productCode: SEASON_1_PASS_PRODUCT.code,
      amount: SEASON_1_PASS_PRODUCT.priceKrw,
      provider: parsed.provider,
      paymentKey: verifiedPayment.paymentKey,
    });

    const entitlement = await grantSeason1PassEntitlement({
      userId: user.id,
      illustrationCredits: SEASON_1_PASS_PRODUCT.illustrationCredits,
    });

    const response = NextResponse.json({
      ok: true,
      orderId: verifiedPayment.orderId,
      hasSeason1Pass: entitlement.season_1_pass,
      illustrationCredits: entitlement.illustration_credits,
      product: SEASON_1_PASS_PRODUCT,
    });
    if (clearKakaoCookie) response.cookies.delete(KAKAOPAY_PENDING_COOKIE);
    return response;
  } catch (error) {
    console.error("[/api/payments/confirm] Error:", error);
    return apiError(error);
  }
}
