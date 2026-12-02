import { fileToDataUrl, resizeImageForApi } from "./imageResize";
import type { Studio } from "./studio";

export type MediaPreset = "portrait" | "expression" | "illustration";

export const MEDIA_PRESET_CONFIG: Record<
  MediaPreset,
  { maxDimension: number; quality: number; maxBytes: number }
> = {
  portrait: { maxDimension: 1024, quality: 0.84, maxBytes: 1_200_000 },
  expression: { maxDimension: 960, quality: 0.82, maxBytes: 900_000 },
  illustration: { maxDimension: 1280, quality: 0.82, maxBytes: 1_500_000 },
};

export const ALLOWED_IMAGE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_PIXELS = 20_000_000;

export async function validateClientImageFile(file: File): Promise<void> {
  if (
    !ALLOWED_IMAGE_MIMES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIMES)[number],
    ) ||
    file.size > MAX_UPLOAD_BYTES
  ) {
    throw new Error("PNG/JPG/WebP, 10MB 이하 이미지를 선택해 주세요.");
  }
  const bitmap = await createImageBitmap(file);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > MAX_UPLOAD_PIXELS) {
    throw new Error("2천만 픽셀 이하 이미지를 선택해 주세요.");
  }
}

async function compressCanvasToWebpDataUrl(
  source: HTMLImageElement | ImageBitmap,
  width: number,
  height: number,
  preset: MediaPreset,
): Promise<string | null> {
  if (typeof document === "undefined") return null;
  const { maxDimension, quality } = MEDIA_PRESET_CONFIG[preset];
  const scale = Math.min(maxDimension / width, maxDimension / height, 1);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/webp", quality),
  );
  if (!blob) return null;

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("이미지를 압축하지 못했어요."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Validates and normalizes a user-uploaded File into a fixed-resolution WebP data URL
 * so IndexedDB Blobs and ZIP backups stay compact.
 */
export async function normalizeImageFileToWebp(
  file: File,
  preset: MediaPreset = "illustration",
): Promise<string> {
  await validateClientImageFile(file);
  if (typeof window === "undefined") {
    return fileToDataUrl(file, MEDIA_PRESET_CONFIG[preset].maxDimension);
  }
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const compressed = await compressCanvasToWebpDataUrl(
        bitmap,
        bitmap.width,
        bitmap.height,
        preset,
      );
      if (compressed && compressed.startsWith("data:image/webp;base64,")) {
        return compressed;
      }
    } finally {
      bitmap.close();
    }
  } catch {
    // Fall back to standard resizer if createImageBitmap or WebP encode is unavailable.
  }
  const resized = await resizeImageForApi(
    file,
    MEDIA_PRESET_CONFIG[preset].maxDimension,
  );
  return fileToDataUrl(resized, MEDIA_PRESET_CONFIG[preset].maxDimension);
}

/**
 * Compresses an AI-generated or existing data URL into a bounded WebP data URL
 * before persisting into Studio state / IndexedDB.
 */
export async function normalizeDataUrlToWebp(
  dataUrl: string,
  preset: MediaPreset = "illustration",
): Promise<string> {
  if (
    typeof window === "undefined" ||
    !dataUrl.startsWith("data:image/")
  ) {
    return dataUrl;
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob);
    try {
      const { maxDimension, maxBytes } = MEDIA_PRESET_CONFIG[preset];
      if (
        blob.type === "image/webp" &&
        bitmap.width <= maxDimension &&
        bitmap.height <= maxDimension &&
        blob.size <= maxBytes
      ) {
        return dataUrl;
      }
      const compressed = await compressCanvasToWebpDataUrl(
        bitmap,
        bitmap.width,
        bitmap.height,
        preset,
      );
      if (compressed && compressed.startsWith("data:image/webp;base64,")) {
        return compressed;
      }
    } finally {
      bitmap.close();
    }
  } catch {
    // Keep original valid data URL if browser canvas conversion fails.
  }
  return dataUrl;
}

export function collectReferencedMediaUrls(studio: Studio): Set<string> {
  const urls = new Set<string>();
  const add = (url?: string | null) => {
    if (url && url.startsWith("data:image/")) urls.add(url);
  };
  add(studio.imageUrl);
  for (const expr of Object.values(studio.expressions)) {
    add(expr?.image);
    add(expr?.candidate);
  }
  for (const card of studio.cards) {
    add(card.referenceImage);
    add(card.image);
    add(card.candidate);
  }
  if (studio.novel) {
    add(studio.novel.cover.imageUrl);
    for (const scene of studio.novel.scenes) {
      add(scene.illustration.imageUrl);
    }
  }
  return urls;
}

export interface CardDeleteImpact {
  linkedScenes: Array<{ id: string; subheading: string; index: number }>;
  imageSharedElsewhere: boolean;
}

export function findCardAssetImpact(
  studio: Studio,
  cardId: string,
): CardDeleteImpact {
  const card = studio.cards.find((c) => c.id === cardId);
  const linkedScenes: CardDeleteImpact["linkedScenes"] = [];
  let imageSharedElsewhere = false;

  if (studio.novel) {
    studio.novel.scenes.forEach((scene, index) => {
      if (scene.cardId === cardId) {
        linkedScenes.push({
          id: scene.id,
          subheading: scene.subheading || `장면 ${index + 1}`,
          index: index + 1,
        });
      }
      if (card?.image && scene.illustration.imageUrl === card.image) {
        imageSharedElsewhere = true;
      }
    });
    if (card?.image && studio.novel.cover.imageUrl === card.image) {
      imageSharedElsewhere = true;
    }
  }

  if (card?.image) {
    if (
      studio.imageUrl === card.image ||
      Object.values(studio.expressions).some(
        (e) => e?.image === card.image || e?.candidate === card.image,
      ) ||
      studio.cards.some(
        (other) =>
          other.id !== cardId &&
          (other.image === card.image ||
            other.candidate === card.image ||
            other.referenceImage === card.image),
      )
    ) {
      imageSharedElsewhere = true;
    }
  }

  return { linkedScenes, imageSharedElsewhere };
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  ratio: number;
  isLowSpace: boolean;
}

export async function estimateStorageUsage(): Promise<StorageEstimateInfo | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return null;
  }
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const ratio = quota > 0 ? usage / quota : 0;
    return {
      usageBytes: usage,
      quotaBytes: quota,
      ratio,
      isLowSpace: quota > 0 && ratio >= 0.8,
    };
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
