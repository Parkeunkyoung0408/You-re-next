"use client";

/**
 * Google Analytics 4 이벤트 (NEXT_PUBLIC_GA_MEASUREMENT_ID 가 없으면 아무것도 보내지 않는다).
 * 퍼널: 1화 시작 → 회차 종료 → 얼굴 공개 → 결제창 노출 → 로그인 → 결제 시작 → 결제 완료
 * 대화 내용·이메일 등 개인정보는 절대 넣지 않는다.
 */

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";

type Params = Record<string, string | number | boolean | undefined | object[]>;

export type AnalyticsEvent =
  | "episode_start"
  | "trial_click"
  | "character_select"
  | "first_message"
  | "login"
  | "episode_end"
  | "face_reveal"
  | "paywall_view"
  | "waitlist_click"
  | "waitlist_channel_click"
  | "waitlist_signup"
  | "login_start"
  | "begin_checkout"
  | "purchase"
  | "ai_quota_hit"
  | "result_card_share";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(event: AnalyticsEvent, params: Params = {}): void {
  if (!GA_MEASUREMENT_ID || typeof window === "undefined" || isAnalyticsExcluded()) return;
  try {
    if (!initialized) {
      pending.push([event, params]);
      return;
    }
    window.gtag?.("event", event, params);
  } catch {
    /* 분석 실패가 서비스 동작을 막으면 안 된다 */
  }
}

const TEST_KEY = "ny-analytics-test";
const LOGIN_KEY = "ny-analytics-login";
const pending: [AnalyticsEvent, Params][] = [];
let initialized = false;
const milestones = new Set<string>();

/** A replay has a new run ID; rewinds/retries within the same run count once. */
export function trackMilestone(event: "first_message" | "episode_end", runId: string | undefined, params: Params): void {
  if (!runId) { track(event, params); return; }
  const key = `ny-ga-${event}-${runId}`;
  if (milestones.has(key)) return;
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch { /* The in-memory guard still prevents repeat events in this page. */ }
  milestones.add(key);
  track(event, { ...params, episode_run_id: runId });
}

/** Exclude the whole test browser session, including automatic page views. */
export function isAnalyticsExcluded(): boolean {
  if (typeof window === "undefined") return true;
  const { hostname, search } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") return true;
  const query = new URLSearchParams(search);
  const test = query.get("analytics_test") === "1" ||
    query.get("utm_source") === "qa" || query.get("utm_medium") === "verification";
  try {
    if (test) window.sessionStorage.setItem(TEST_KEY, "1");
    return test || window.sessionStorage.getItem(TEST_KEY) === "1";
  } catch {
    // With unavailable storage, do not risk attributing a QA continuation to real users.
    return true;
  }
}

/** Persist only non-identifying login metadata; consume after the full-page redirect. */
export function recordCompletedLogin(method: string): void {
  if (isAnalyticsExcluded()) return;
  try {
    window.sessionStorage.setItem(LOGIN_KEY, JSON.stringify({ method, at: Date.now() }));
  } catch { /* Analytics must never interrupt authentication. */ }
}

export function initializeAnalytics(): boolean {
  if (!GA_MEASUREMENT_ID || isAnalyticsExcluded() || window.location.pathname === "/auth/callback") return false;
  if (initialized) return true;
  const analyticsWindow = window as Window & { dataLayer?: unknown[] };
  analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
  window.gtag = function () { analyticsWindow.dataLayer!.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID);
  initialized = true;
  for (const [event, params] of pending.splice(0)) track(event, params);
  try {
    const saved = window.sessionStorage.getItem(LOGIN_KEY);
    window.sessionStorage.removeItem(LOGIN_KEY);
    if (saved) {
      const login = JSON.parse(saved) as { method: string; at: number };
      if (["kakao", "email", "unknown"].includes(login.method) && Date.now() - login.at < 300_000) {
        track("login", { method: login.method });
      }
    }
  } catch { /* Ignore unavailable storage or expired data. */ }
  return true;
}
