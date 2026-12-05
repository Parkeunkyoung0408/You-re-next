"use client";

import { track, recordCompletedLogin } from "./analytics";

/**
 * Supabase 이메일 링크(매직 링크) 로그인 — SDK 없이 Auth REST API만 사용한다.
 *
 * 서버(lib/supabaseServer.ts)는 `sb-access-token` 쿠키 또는 Bearer 헤더로 사용자를 확인하므로,
 * 로그인에 성공하면 access token을 쿠키에 저장하고 refresh token으로 만료 전에 갱신한다.
 */

const ACCESS_COOKIE = "sb-access-token";
const SESSION_STORAGE_KEY = "ny-auth-session";
/** 만료 이 시간(초) 전부터는 미리 갱신한다 */
const REFRESH_MARGIN_SECONDS = 120;

interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix seconds
  email?: string;
}

function getPublicConfig(): { url: string; publishableKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

export function isAuthConfigured(): boolean {
  return getPublicConfig() !== null;
}

function readSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSession(session: StoredSession) {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // 저장 실패해도 쿠키만으로 이번 세션은 동작한다
  }
  const maxAge = Math.max(0, session.expiresAt - Math.floor(Date.now() / 1000));
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${ACCESS_COOKIE}=${encodeURIComponent(
    session.accessToken,
  )}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function signOut() {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  document.cookie = `${ACCESS_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  if (typeof window.dispatchEvent === "function") window.dispatchEvent(new Event("ny-auth-changed"));
}

export function getSignedInEmail(): string | null {
  return readSession()?.email ?? null;
}

/** 기존 콜백의 세션 저장 흐름으로 카카오 로그인을 시작한다. */
export function signInWithKakao(nextPath: "/play" | "/play?pass=resume" = "/play"): void {
  const cfg = getPublicConfig();
  if (!cfg) {
    throw new Error("로그인 설정이 아직 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
  }
  const params = new URLSearchParams({
    provider: "kakao",
    // `scopes`는 기본 항목에 추가되므로, 전달용 `scope`로 이메일 요청을 제외한다.
    scope: "profile_nickname profile_image",
    redirect_to: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
  });
  track("login_start", {
    method: "kakao",
    context: nextPath.includes("pass=resume") ? "paywall" : "lobby",
  });
  window.location.assign(`${cfg.url}/auth/v1/authorize?${params}`);
}

/** 이메일로 로그인 링크를 보낸다. 링크를 누르면 /auth/callback 으로 돌아온다. */
export async function sendLoginLink(
  email: string,
  nextPath = "/play",
): Promise<void> {
  const cfg = getPublicConfig();
  if (!cfg) {
    throw new Error("로그인 설정(Supabase)이 아직 연결되지 않았어요.");
  }
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
    nextPath,
  )}`;
  const res = await fetch(
    `${cfg.url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`,
    {
      method: "POST",
      headers: {
        apikey: cfg.publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, create_user: true }),
    },
  );
  if (!res.ok) {
    if (res.status === 429) {
      throw new Error("잠시 후 다시 시도해 주세요. (메일 발송 제한)");
    }
    throw new Error("로그인 메일을 보내지 못했어요. 이메일 주소를 확인해 주세요.");
  }
}

/**
 * /auth/callback 에서 호출. URL 해시(#access_token=...)에 담긴 세션을 저장한다.
 * 실패하면 사용자에게 보여줄 메시지를 담아 throw 한다.
 */
export async function completeLoginFromUrl(): Promise<void> {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const errorDescription =
    hash.get("error_description") ||
    new URLSearchParams(window.location.search).get("error_description");
  if (errorDescription) {
    if (errorDescription.includes("Error getting user email from external provider")) {
      throw new Error(
        "이메일 없는 카카오 계정의 로그인이 아직 허용되지 않았어요. 서비스 로그인 설정을 확인해 주세요.",
      );
    }
    throw new Error(
      errorDescription.includes("expired")
        ? "로그인 링크가 만료됐어요. 다시 요청해 주세요."
        : "로그인을 완료하지 못했어요. 로비에서 다시 로그인해 주세요.",
    );
  }

  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  const expiresIn = Number(hash.get("expires_in") || "3600");
  if (!accessToken || !refreshToken) {
    throw new Error("로그인 정보를 찾지 못했어요. 로그인 버튼을 다시 눌러 주세요.");
  }

  const cfg = getPublicConfig();
  if (!cfg) throw new Error("로그인 설정을 확인해 주세요.");
  const response = await fetch(`${cfg.url}/auth/v1/user`, {
    headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error("로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.");
  const user = await response.json() as { email?: string; app_metadata?: { provider?: string } };
  writeSession({
    accessToken,
    refreshToken,
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    email: user.email,
  });
  const provider = user.app_metadata?.provider;
  recordCompletedLogin(provider === "kakao" || provider === "email" ? provider : "unknown");
}

/**
 * 유료 API를 부르기 전에 호출. 토큰이 곧 만료되면 refresh token으로 갱신해 쿠키를 새로 쓴다.
 * 로그인 상태면 true, 아니면 false.
 */
export async function ensureFreshSession(): Promise<boolean> {
  const cfg = getPublicConfig();
  const session = readSession();
  if (!cfg || !session) return false;

  const now = Math.floor(Date.now() / 1000);
  if (session.expiresAt - now > REFRESH_MARGIN_SECONDS) {
    // 쿠키가 지워졌을 수 있으니 다시 써 둔다
    writeSession(session);
    return true;
  }

  try {
    const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: cfg.publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
    if (!res.ok) {
      signOut();
      return false;
    }
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!data.access_token || !data.refresh_token) {
      signOut();
      return false;
    }
    writeSession({
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: now + (data.expires_in ?? 3600),
      email: session.email,
    });
    return true;
  } catch {
    return false;
  }
}
