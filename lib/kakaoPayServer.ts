/**
 * 카카오페이 단건결제 (가맹점 직접 계약, https://developers.kakaopay.com)
 * 흐름: 결제 준비(ready) → 카카오페이 결제창 → approval_url?pg_token=… → 결제 승인(approve)
 * 서버 전용 모듈. 시크릿 키를 클라이언트로 보내지 않는다.
 */

const KAKAOPAY_API_BASE = "https://open-api.kakaopay.com/online/v1/payment";

/** ready 단계에서 받은 tid를 approve까지 들고 가는 쿠키 (approval_url 쿼리는 유실될 수 있음) */
export const KAKAOPAY_PENDING_COOKIE = "kp_pending";
/** 카카오페이 tid 유효 시간에 맞춘 쿠키 수명 */
export const KAKAOPAY_PENDING_MAX_AGE_SECONDS = 15 * 60;

interface KakaoPayConfig {
  cid: string;
  secretKey: string;
}

function getKakaoPayConfig(): KakaoPayConfig | null {
  const secretKey = process.env.KAKAOPAY_SECRET_KEY?.trim();
  const cid = process.env.KAKAOPAY_CID?.trim();
  if (!secretKey || !cid) return null;
  return { cid, secretKey };
}

export function isKakaoPayConfigured(): boolean {
  return getKakaoPayConfig() !== null;
}

async function callKakaoPay<T>(
  path: "ready" | "approve",
  body: Record<string, unknown>,
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const cfg = getKakaoPayConfig();
  if (!cfg) {
    throw new Error("KAKAOPAY_SECRET_KEY / KAKAOPAY_CID 환경변수가 설정되지 않았습니다.");
  }
  const res = await fetch(`${KAKAOPAY_API_BASE}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `SECRET_KEY ${cfg.secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ cid: cfg.cid, ...body }),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`[kakaopay:${path}] ${res.status} ${text.slice(0, 500)}`);
    return { ok: false, status: res.status, error: text.slice(0, 500) };
  }
  return { ok: true, data: JSON.parse(text) as T };
}

export interface KakaoPayReadyResult {
  tid: string;
  next_redirect_pc_url: string;
  next_redirect_mobile_url: string;
  next_redirect_app_url?: string;
}

export async function kakaoPayReady(params: {
  orderId: string;
  userId: string;
  itemName: string;
  amount: number;
  approvalUrl: string;
  cancelUrl: string;
  failUrl: string;
}) {
  return callKakaoPay<KakaoPayReadyResult>("ready", {
    partner_order_id: params.orderId,
    partner_user_id: params.userId,
    item_name: params.itemName,
    quantity: 1,
    total_amount: params.amount,
    tax_free_amount: 0,
    approval_url: params.approvalUrl,
    cancel_url: params.cancelUrl,
    fail_url: params.failUrl,
  });
}

export interface KakaoPayApproveResult {
  aid: string;
  tid: string;
  partner_order_id: string;
  partner_user_id: string;
  payment_method_type?: string;
  amount: { total: number };
  approved_at?: string;
}

export async function kakaoPayApprove(params: {
  tid: string;
  orderId: string;
  userId: string;
  pgToken: string;
}) {
  return callKakaoPay<KakaoPayApproveResult>("approve", {
    tid: params.tid,
    partner_order_id: params.orderId,
    partner_user_id: params.userId,
    pg_token: params.pgToken,
  });
}

export function encodePendingCookie(value: { tid: string; orderId: string }): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function readPendingCookie(
  request: Request,
): { tid: string; orderId: string } | null {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(
    new RegExp(`(?:^|;\\s*)${KAKAOPAY_PENDING_COOKIE}=([^;]+)`),
  );
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(match[1], "base64url").toString("utf8"),
    ) as { tid?: unknown; orderId?: unknown };
    if (typeof parsed.tid === "string" && typeof parsed.orderId === "string") {
      return { tid: parsed.tid, orderId: parsed.orderId };
    }
  } catch {
    /* 손상된 쿠키는 무시 */
  }
  return null;
}
