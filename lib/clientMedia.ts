import { imageUrlToBase64 } from "./imageResize";
import {
  normalizeImageFileToWebp,
  type MediaPreset,
} from "./mediaAssets";

export async function readImage(
  file: File,
  preset: MediaPreset = "illustration",
) {
  return normalizeImageFileToWebp(file, preset);
}

export async function jsonRequest(path: string, body: unknown) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "요청에 실패했습니다.");
  return data;
}

export async function referencePayload(url: string) {
  const ref = await imageUrlToBase64(url);
  if (!ref) throw new Error("기준 이미지를 읽지 못했어요.");
  return { referenceImageBase64: ref.base64, referenceMimeType: ref.mimeType };
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
