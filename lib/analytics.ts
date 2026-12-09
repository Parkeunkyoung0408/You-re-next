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
  dispatchEvent({ event, params });
}

type PendingEvent = {
  event: AnalyticsEvent;
  params: Params;
  onDispatch?: () => void;
  onDrop?: () => void;
};

function dispatchEvent(entry: PendingEvent): void {
  if (!GA_MEASUREMENT_ID || typeof window === "undefined" || isAnalyticsExcluded()) {
    entry.onDrop?.();
    return;
  }
  try {
    if (!initialized) {
      pending.push(entry);
      return;
    }
    if (typeof window.gtag !== "function") {
      entry.onDrop?.();
      return;
    }
    window.gtag("event", entry.event, entry.params);
    // This acknowledges the local tag queue, not GA's network receipt.
    entry.onDispatch?.();
  } catch {
    entry.onDrop?.();
    /* 분석 실패가 서비스 동작을 막으면 안 된다 */
  }
}

const TEST_KEY = "ny-analytics-test";
const LOGIN_KEY = "ny-analytics-login";
const pending: PendingEvent[] = [];
let initialized = false;
let excludedInMemory = false;
const milestones = new Set<string>();

/** A replay has a new run ID; rewinds/retries within the same run count once. */
export function trackMilestone(event: "first_message" | "episode_end", runId: string | undefined, params: Params): void {
  if (!runId) { track(event, params); return; }
  const key = `ny-ga-${event}-${runId}`;
  if (milestones.has(key)) return;
  try {
    if (window.sessionStorage.getItem(key)) return;
  } catch { /* The in-memory guard still prevents repeat events in this page. */ }
  milestones.add(key);
  dispatchEvent({
    event,
    params: { ...params, episode_run_id: runId },
    onDispatch: () => {
      try { window.sessionStorage.setItem(key, "1"); } catch { /* Keep the in-memory guard. */ }
    },
    onDrop: () => { milestones.delete(key); },
  });
}

/** Exclude the whole test browser session, including automatic page views. */
export function isAnalyticsExcluded(): boolean {
  if (typeof window === "undefined") return true;
  const { hostname, search } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") return true;
  const query = new URLSearchParams(search);
  const test = query.get("analytics_test") === "1" ||
    query.get("utm_source") === "qa" || query.get("utm_medium") === "verification";
  if (test) excludedInMemory = true;
  try {
    if (test) window.sessionStorage.setItem(TEST_KEY, "1");
    if (window.sessionStorage.getItem(TEST_KEY) === "1") excludedInMemory = true;
  } catch {
    // Storage failure alone does not make a visitor QA traffic.
    // Keep known QA excluded across client-side navigation without storage.
  }
  return excludedInMemory;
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
  for (const entry of pending.splice(0)) dispatchEvent(entry);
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
