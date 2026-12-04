// Server-side Supabase access. API keys go in apikey; only user JWTs use Bearer.
export interface SupabaseUser {
  id: string;
  email?: string;
  kakaoId?: string;
}

export interface UserEntitlementRecord {
  user_id: string;
  season_1_pass: boolean;
  illustration_credits: number;
  granted_at: string | null;
}

function getSupabaseConfig(): {
  url: string;
  publishableKey: string;
  secretKey: string;
} | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim() || "";
  if (!url || !publishableKey || !secretKey) return null;
  return { url, publishableKey, secretKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

function extractAccessToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)sb-access-token=([^;]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return null;
}

export async function getSupabaseUserFromRequest(
  request: Request,
): Promise<SupabaseUser | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  const token = extractAccessToken(request);
  if (!token) return null;

  const res = await fetch(`${cfg.url}/auth/v1/user`, {
    method: "GET",
    headers: {
      apikey: cfg.publishableKey,
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  if (!res.ok) return null;
  const data = (await res.json()) as { id?: string; email?: string; identities?: { provider: string; id?: string; identity_data?: { sub?: string; provider_id?: string } }[] };
  if (!data?.id) return null;
  const identity = data.identities?.find((item) => item.provider === "kakao");
  const kakaoId = identity?.identity_data?.sub ?? identity?.identity_data?.provider_id ?? identity?.id;
  return { id: data.id, email: data.email, ...(kakaoId ? { kakaoId: String(kakaoId) } : {}) };
}

export async function fetchUserEntitlement(
  userId: string,
): Promise<UserEntitlementRecord | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  const res = await fetch(
    `${cfg.url}/rest/v1/user_entitlements?user_id=eq.${encodeURIComponent(userId)}&select=user_id,season_1_pass,illustration_credits,granted_at`,
    {
      method: "GET",
      headers: {
        apikey: cfg.secretKey,
      },
      cache: "no-store",
    },
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as UserEntitlementRecord[];
  return rows[0] ?? null;
}

export async function grantSeason1PassEntitlement(params: {
  userId: string;
  illustrationCredits: number;
}): Promise<UserEntitlementRecord> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  }

  const now = new Date().toISOString();
  const existing = await fetchUserEntitlement(params.userId);
  const nextCredits = Math.max(
    params.illustrationCredits,
    existing?.illustration_credits ?? 0,
  );

  const res = await fetch(`${cfg.url}/rest/v1/user_entitlements`, {
    method: "POST",
    headers: {
      apikey: cfg.secretKey,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify({
      user_id: params.userId,
      season_1_pass: true,
      illustration_credits: nextCredits,
      granted_at: existing?.granted_at ?? now,
      updated_at: now,
    }),
  });

  if (!res.ok) {
    throw new Error("결제 권한을 저장하지 못했습니다.");
  }
  const rows = (await res.json()) as UserEntitlementRecord[];
  return rows[0];
}

export async function consumeUserIllustrationCredit(
  userId: string,
): Promise<number> {
  const cfg = getSupabaseConfig();
  if (!cfg) return -1;

  const res = await fetch(
    `${cfg.url}/rest/v1/rpc/consume_illustration_credit`,
    {
      method: "POST",
      headers: {
        apikey: cfg.secretKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_user_id: userId }),
    },
  );

  if (!res.ok) return -1;
  const remaining = (await res.json()) as number;
  return typeof remaining === "number" ? remaining : -1;
}

export async function recordVerifiedPayment(params: {
  orderId: string;
  userId: string;
  productCode: string;
  amount: number;
  provider: "toss" | "portone" | "kakaopay";
  paymentKey: string;
}): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  }

  const res = await fetch(`${cfg.url}/rest/v1/payments`, {
    method: "POST",
    headers: {
      apikey: cfg.secretKey,
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates",
    },
    body: JSON.stringify({
      order_id: params.orderId,
      user_id: params.userId,
      product_code: params.productCode,
      amount: params.amount,
      provider: params.provider,
      payment_key: params.paymentKey,
      status: "APPROVED",
      approved_at: new Date().toISOString(),
    }),
  });

  if (!res.ok) {
    throw new Error("결제 내역 저장에 실패했습니다.");
  }
}

export async function uploadNovelIllustrationToStorage(params: {
  userId: string;
  characterId: string;
  buffer: Buffer;
  contentType: string;
  ext: string;
}): Promise<string | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  const objectPath = `${params.userId}/${params.characterId}-${Date.now()}.${params.ext}`;
  const res = await fetch(
    `${cfg.url}/storage/v1/object/novel-illustrations/${objectPath}`,
    {
      method: "POST",
      headers: {
        apikey: cfg.secretKey,
        "Content-Type": params.contentType,
        "x-upsert": "true",
      },
      body: new Uint8Array(params.buffer),
    },
  );

  if (!res.ok) return null;
  return `${cfg.url}/storage/v1/object/public/novel-illustrations/${objectPath}`;
}
