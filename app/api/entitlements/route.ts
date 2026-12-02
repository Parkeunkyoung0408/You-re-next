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

export async function GET(request: Request) {
  const configured = isSupabaseConfigured();
  const strict = isPaywallStrict();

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
  });
}
