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
  if (!GA_MEASUREMENT_ID || typeof window === "undefined") return;
  try {
    window.gtag?.("event", event, params);
  } catch {
    /* 분석 실패가 서비스 동작을 막으면 안 된다 */
  }
}
