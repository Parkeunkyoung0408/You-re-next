import { NextResponse } from "next/server";
import {
  consumeUserIllustrationCredit,
  fetchUserEntitlement,
  getSupabaseUserFromRequest,
  isSupabaseConfigured,
} from "./supabaseServer";

import { SEASON_1_PASS_PRODUCT } from "./seasonPass";

export { SEASON_1_PASS_PRODUCT };

export type PaidFeature = "ep2_plus" | "novel" | "illustrate";

export interface EntitlementCheckSuccess {
  allowed: true;
  mode: "supabase" | "local_preview";
  userId: string | null;
  remainingIllustrationCredits: number | null;
}

export interface EntitlementCheckDenied {
  allowed: false;
  response: NextResponse;
}

export type EntitlementCheckResult =
  | EntitlementCheckSuccess
  | EntitlementCheckDenied;

/**
 * 유료 기능을 서버에서 막을지.
 * 운영(production)에서는 Supabase 설정이 빠져도 열지 않는다(fail-closed):
 * 이때는 로그인할 수 없으므로 유료 기능은 전부 차단된다.
 * 무료 공개는 PAYWALL_ENFORCEMENT=preview 로 명시해야만 가능하다.
 */
export function isPaywallStrict(): boolean {
  if (process.env.PAYWALL_ENFORCEMENT === "preview") return false;
  if (process.env.PAYWALL_ENFORCEMENT === "strict") return true;
  if (process.env.NODE_ENV === "production") return true;
  return isSupabaseConfigured();
}

export async function verifyPaidFeatureAccess(
  request: Request,
  feature: PaidFeature,
): Promise<EntitlementCheckResult> {
  if (!isPaywallStrict()) {
    return {
      allowed: true,
      mode: "local_preview",
      userId: null,
      remainingIllustrationCredits: SEASON_1_PASS_PRODUCT.illustrationCredits,
    };
  }

  const user = await getSupabaseUserFromRequest(request);
  if (!user) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error:
            "2화 이후 콘텐츠 및 시즌 패스 이용을 위해 간편 로그인이 필요합니다.",
          code: "AUTH_REQUIRED",
        },
        { status: 401 },
      ),
    };
  }

  const entitlement = await fetchUserEntitlement(user.id);
  if (!entitlement?.season_1_pass) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error:
            "시즌 1 올인원 패스(3,900원) 구매 후 2·3화 대면 데이트와 로맨스 웹소설을 이용하실 수 있습니다.",
          code: "PAYMENT_REQUIRED",
          product: SEASON_1_PASS_PRODUCT,
        },
        { status: 402 },
      ),
    };
  }

  if (feature === "illustrate" && entitlement.illustration_credits <= 0) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error:
            "시즌 1 패스에 포함된 AI 장면 삽화 생성권(2장)을 모두 사용하셨습니다.",
          code: "ILLUSTRATION_CREDITS_EXHAUSTED",
        },
        { status: 402 },
      ),
    };
  }

  return {
    allowed: true,
    mode: "supabase",
    userId: user.id,
    remainingIllustrationCredits: entitlement.illustration_credits,
  };
}

export async function deductIllustrationCreditIfEnforced(
  access: EntitlementCheckSuccess,
): Promise<number | null> {
  if (access.mode !== "supabase" || !access.userId) {
    return access.remainingIllustrationCredits;
  }
  return consumeUserIllustrationCredit(access.userId);
}
