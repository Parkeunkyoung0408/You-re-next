import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

export const ALLOWED_SERVER_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 20_000_000;

export function validateOrigin(request: Request) {
  const origin = request.headers.get("origin");
  // Next.js may normalize request.url to localhost; compare the browser-facing Host.
  const host = request.headers.get("host") || new URL(request.url).host;

  if (!origin) {
    // In production, block non-browser scripts that omit Origin unless same-origin fetch metadata/referer matches.
    if (process.env.NODE_ENV === "production") {
      const secFetchSite = request.headers.get("sec-fetch-site");
      const referer = request.headers.get("referer");
      let sameHostReferer = false;
      if (referer) {
        try {
          const refUrl = new URL(referer);
          sameHostReferer =
            refUrl.host === host &&
            ["http:", "https:"].includes(refUrl.protocol);
        } catch {
          sameHostReferer = false;
        }
      }
      if (secFetchSite !== "same-origin" && !sameHostReferer) {
        throw new Error("다른 출처의 요청은 허용하지 않습니다.");
      }
    }
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error("다른 출처의 요청은 허용하지 않습니다.");
  }
  if (
    parsed.host !== host ||
    !["http:", "https:"].includes(parsed.protocol)
  ) {
    throw new Error("다른 출처의 요청은 허용하지 않습니다.");
  }
}

export function legacyStudioDisabledResponse(): Response | null {
  if (process.env.ENABLE_LEGACY_STUDIO_API === "true") {
    return null;
  }
  return Response.json(
    {
      error: "이 엔드포인트는 이전 스튜디오 버전용으로 비활성화되었습니다.",
      code: "LEGACY_ROUTE_DISABLED",
    },
    { status: 410 },
  );
}

export async function readRequest(
  request: Request,
  maxBytes = 16 * 1024 * 1024,
) {
  validateOrigin(request);
  if (Number(request.headers.get("content-length") || 0) > maxBytes) {
    throw new Error("요청이 너무 큽니다.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error("요청 본문이 없습니다.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("요청이 너무 큽니다.");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export function aiClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === "your_gemini_api_key_here") {
    throw new Error(
      "GEMINI_API_KEY를 설정해 주세요. 직접 업로드와 카드 저장은 API 키 없이 사용할 수 있어요.",
    );
  }
  return new GoogleGenAI({ apiKey: key });
}

export const ReferenceSchema = z.object({
  referenceImageBase64: z.string().min(1).max(14_000_000),
  referenceMimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
});

export async function validateImageBuffer(data: Buffer, mime: string) {
  if (!ALLOWED_SERVER_MIMES.has(mime)) {
    throw new Error("PNG, JPG, WebP 형식의 이미지만 지원합니다.");
  }
  if (data.length === 0 || data.length > MAX_IMAGE_BYTES) {
    throw new Error("이미지는 10MB 이하여야 합니다.");
  }
  // Use sharp's decoder to verify real image format and pixel count against decompression bombs.
  const sharp = (await import("sharp")).default;
  let meta: { width?: number; height?: number; format?: string };
  try {
    meta = await sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
  } catch {
    throw new Error("이미지 형식 또는 크기가 올바르지 않습니다.");
  }
  if (
    !meta.width ||
    !meta.height ||
    meta.width * meta.height > MAX_IMAGE_PIXELS ||
    `image/${meta.format}` !== mime
  ) {
    throw new Error("이미지 형식 또는 크기가 올바르지 않습니다.");
  }
}

export async function validateReference(base64: string, mime: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error("잘못된 이미지 데이터입니다.");
  }
  const data = Buffer.from(base64, "base64");
  await validateImageBuffer(data, mime);
}

/** 네트워크가 잠깐 끊긴 경우 (Node fetch는 "fetch failed" + cause.code 로 던진다) */
export function isNetworkError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  const cause = (error as { cause?: { code?: string; message?: string } })
    ?.cause;
  const causeText = `${cause?.code ?? ""} ${cause?.message ?? ""}`;
  return /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|UND_ERR|socket hang up|network/i.test(
    `${msg} ${causeText}`,
  );
}

export function isTransientGeminiError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    /503|UNAVAILABLE|high demand|overloaded|temporarily unavailable/i.test(
      msg,
    ) || isNetworkError(error)
  );
}

// 2026-12 기준 신규 키에서 응답하는 모델만 둔다 (2.5-flash-lite, 2.0-flash 는 404)
const DEFAULT_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
];

export async function generateContentWithRetry(
  ai: Pick<GoogleGenAI, "models">,
  request: Parameters<GoogleGenAI["models"]["generateContent"]>[0],
  options?: {
    retriesPerModel?: number;
    baseDelayMs?: number;
    fallbackModels?: string[];
  },
) {
  const retries = options?.retriesPerModel ?? 2;
  const baseDelayMs = options?.baseDelayMs ?? 600;
  const configuredFallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const candidates = Array.from(
    new Set([
      request.model,
      ...(configuredFallback ? [configuredFallback] : []),
      ...(options?.fallbackModels ?? DEFAULT_FALLBACK_MODELS),
    ]),
  );

  let lastError: unknown;
  for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
    const model = candidates[mIdx];
    const maxAttempts = mIdx === 0 ? retries + 1 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({ ...request, model });
      } catch (err) {
        if (!isTransientGeminiError(err)) {
          // 기본 모델의 진짜 오류(형식·한도 등)는 그대로 알린다.
          // 예비 모델이 없어졌거나(404) 거절하면 원래 오류를 유지한 채 다음 예비 모델로 넘어간다.
          if (mIdx === 0) throw err;
          break;
        }
        lastError = err;
        const isLastAttemptForModel = attempt === maxAttempts - 1;
        if (!isLastAttemptForModel) {
          await new Promise((r) =>
            setTimeout(r, baseDelayMs * (attempt + 1)),
          );
        }
      }
    }
  }
  throw lastError;
}

export function apiError(error: unknown) {
  const isValidation = error instanceof z.ZodError;
  const rawMessage = error instanceof Error ? error.message : "";
  const isQuota =
    /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage);
  const isOverloaded = isTransientGeminiError(error);
  const message = isValidation
    ? "입력 또는 AI 응답 형식이 올바르지 않습니다."
    : isQuota
      ? "오늘 무료 Gemini AI 사용 한도에 도달했어요. 무료 체험 모드로 이어가거나 한도 초기화 후 다시 시도해 주세요."
      : isOverloaded && isNetworkError(error)
        ? "AI 서버와 연결이 잠깐 끊겼어요. 잠시 후 다시 보내 주세요."
      : isOverloaded
        ? "현재 Gemini AI 서버에 일시적으로 요청이 몰려 응답이 지연되고 있어요. 잠시 후 다시 시도하거나 무료 체험 모드로 이어가 주세요."
        : rawMessage || "요청을 처리하지 못했습니다.";
  const status = isValidation
    ? 400
    : isQuota
      ? 429
      : isOverloaded
        ? 503
        : message.includes("다른 출처")
          ? 403
          : message.includes("너무 큽니다") ||
              message.includes("10MB 이하") ||
              message.includes("이미지 형식") ||
              message.includes("형식의 이미지만") ||
              message.includes("잘못된 이미지")
            ? 400
            : 502;
  const code = isQuota
    ? "QUOTA_EXCEEDED"
    : isOverloaded
      ? "MODEL_OVERLOADED"
      : undefined;
  return Response.json(
    { error: message, ...(code ? { code } : {}) },
    { status },
  );
}
