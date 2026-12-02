"use client";

import { SEASON_1_PASS_PRODUCT } from "./seasonPass";

/** 토스페이먼츠 결제창 SDK v2 (https://docs.tosspayments.com) */
const TOSS_SDK_URL = "https://js.tosspayments.com/v2/standard";

interface TossPaymentInstance {
  requestPayment(params: {
    method: "CARD";
    amount: { currency: "KRW"; value: number };
    orderId: string;
    orderName: string;
    successUrl: string;
    failUrl: string;
    customerEmail?: string;
  }): Promise<void>;
}

type TossPaymentsFactory = (clientKey: string) => {
  payment(params: { customerKey: string }): TossPaymentInstance;
};

declare global {
  interface Window {
    TossPayments?: TossPaymentsFactory;
  }
}

let sdkPromise: Promise<TossPaymentsFactory> | null = null;

function loadTossSdk(): Promise<TossPaymentsFactory> {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TOSS_SDK_URL;
    script.async = true;
    script.onload = () => {
      if (window.TossPayments) resolve(window.TossPayments);
      else reject(new Error("결제 모듈을 불러오지 못했어요."));
    };
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error("결제 모듈을 불러오지 못했어요. 네트워크를 확인해 주세요."));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

export function isTossConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim());
}

function createOrderId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `s1pass-${Date.now()}-${random}`; // 토스 규칙: 6~64자, 영문·숫자·-·_
}

/**
 * 시즌 1 올인원 패스 결제창을 연다.
 * 결제가 끝나면 토스가 /pay/success 또는 /pay/fail 로 이동시킨다.
 */
export async function requestSeasonPassPayment(params: {
  userId: string;
  email?: string | null;
}): Promise<void> {
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim();
  if (!clientKey) {
    throw new Error("결제 설정(토스페이먼츠 키)이 아직 연결되지 않았어요.");
  }

  const TossPayments = await loadTossSdk();
  const payment = TossPayments(clientKey).payment({
    customerKey: params.userId,
  });

  await payment.requestPayment({
    method: "CARD", // 카드·간편결제 통합 결제창
    amount: { currency: "KRW", value: SEASON_1_PASS_PRODUCT.priceKrw },
    orderId: createOrderId(),
    orderName: SEASON_1_PASS_PRODUCT.name,
    successUrl: `${window.location.origin}/pay/success`,
    failUrl: `${window.location.origin}/pay/fail`,
    customerEmail: params.email ?? undefined,
  });
}
