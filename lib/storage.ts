// Media assets are stored as deduplicated Blobs in the `media_assets` object store
// (not object URLs or localStorage strings), with backward compatibility for v1 inline Blobs.
import {
  recoverStudioWithReport,
  StudioSchema,
  type RecoveryReport,
  type Studio,
} from "./studio";

const DB_NAME = "persona-studio";
const DB_VERSION = 2;
const PROJECTS_STORE = "projects";
const MEDIA_STORE = "media_assets";

function openDB() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE);
      }
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE);
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function hashDataUrl(input: string): string {
  // Fast deterministic 64-bit-ish hash (two 32-bit FNV-1a lanes) for content deduplication.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `media-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}-${input.length}`;
}

const blobCache = new Map<string, Promise<Blob>>();

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  if (!blobCache.has(dataUrl)) {
    if (blobCache.size >= 48) {
      blobCache.delete(blobCache.keys().next().value!);
    }
    blobCache.set(
      dataUrl,
      fetch(dataUrl).then((r) => r.blob()),
    );
  }
  return blobCache.get(dataUrl)!;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function packMediaForStore(
  value: unknown,
  assets: Map<string, Blob>,
): Promise<unknown> {
  if (typeof value === "string" && value.startsWith("data:image/")) {
    const key = hashDataUrl(value);
    if (!assets.has(key)) {
      assets.set(key, await dataUrlToBlob(value));
    }
    return { __mediaKey: key };
  }
  if (Array.isArray(value)) {
    return Promise.all(value.map((item) => packMediaForStore(item, assets)));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(value).map(async ([k, v]) => [
          k,
          await packMediaForStore(v, assets),
        ]),
      ),
    );
  }
  return value;
}

async function unpackMediaFromStore(
  value: unknown,
  readAsset: (key: string) => Promise<Blob | undefined>,
  memo: Map<string, Promise<string>>,
): Promise<unknown> {
  if (value && typeof value === "object") {
    // v2 deduplicated media asset reference
    if (
      "__mediaKey" in value &&
      typeof (value as { __mediaKey: unknown }).__mediaKey === "string"
    ) {
      const key = (value as { __mediaKey: string }).__mediaKey;
      if (!memo.has(key)) {
        memo.set(
          key,
          readAsset(key).then((blob) => {
            if (!(blob instanceof Blob)) {
              throw new Error(`저장된 미디어 자산(${key})을 찾을 수 없습니다.`);
            }
            return blobToDataUrl(blob);
          }),
        );
      }
      return memo.get(key)!;
    }
    // v1 inline Blob compatibility
    if (
      "__media" in value &&
      (value as { __media: unknown }).__media instanceof Blob
    ) {
      return blobToDataUrl((value as { __media: Blob }).__media);
    }
  }
  if (Array.isArray(value)) {
    return Promise.all(
      value.map((item) => unpackMediaFromStore(item, readAsset, memo)),
    );
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(value).map(async ([k, v]) => [
          k,
          await unpackMediaFromStore(v, readAsset, memo),
        ]),
      ),
    );
  }
  return value;
}

export async function packMedia(value: unknown): Promise<unknown> {
  if (typeof value === "string" && value.startsWith("data:image/")) {
    return { __media: await dataUrlToBlob(value) };
  }
  if (Array.isArray(value)) return Promise.all(value.map(packMedia));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(value).map(async ([k, v]) => [k, await packMedia(v)]),
      ),
    );
  }
  return value;
}

export async function unpackMedia(value: unknown): Promise<unknown> {
  return unpackMediaFromStore(
    value,
    async () => undefined,
    new Map<string, Promise<string>>(),
  );
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "QuotaExceededError" ||
    error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    /quota/i.test(error.message)
  );
}

export async function loadStudioWithReport(): Promise<{
  studio: Studio;
  report: RecoveryReport;
} | null> {
  const db = await openDB();
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const r = db
        .transaction(PROJECTS_STORE, "readonly")
        .objectStore(PROJECTS_STORE)
        .get("current");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    if (!value) return null;

    const readAsset = (key: string) =>
      new Promise<Blob | undefined>((resolve, reject) => {
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          resolve(undefined);
          return;
        }
        const r = db
          .transaction(MEDIA_STORE, "readonly")
          .objectStore(MEDIA_STORE)
          .get(key);
        r.onsuccess = () => resolve(r.result as Blob | undefined);
        r.onerror = () => reject(r.error);
      });

    const unpacked = await unpackMediaFromStore(
      value,
      readAsset,
      new Map<string, Promise<string>>(),
    );
    return recoverStudioWithReport(unpacked);
  } finally {
    db.close();
  }
}

export async function loadStudio(): Promise<Studio | null> {
  const loaded = await loadStudioWithReport();
  return loaded ? loaded.studio : null;
}

let queue: Promise<void> = Promise.resolve();

export function saveStudio(state: Studio) {
  const operation = queue
    .catch(() => {})
    .then(async () => {
      if (!StudioSchema.safeParse(state).success) {
        throw new Error(
          "편집 중인 필수 항목을 확인해 주세요. 마지막으로 저장된 정상 데이터는 유지됩니다.",
        );
      }
      const assets = new Map<string, Blob>();
      const packed = await packMediaForStore(state, assets);
      const db = await openDB();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction([PROJECTS_STORE, MEDIA_STORE], "readwrite");
          const mediaStore = tx.objectStore(MEDIA_STORE);
          for (const [key, blob] of assets) {
            mediaStore.put(blob, key);
          }
          tx.objectStore(PROJECTS_STORE).put(packed, "current");

          // Prune orphaned media Blobs that are no longer referenced by current project
          const existingKeysReq = mediaStore.getAllKeys();
          existingKeysReq.onsuccess = () => {
            for (const existingKey of existingKeysReq.result) {
              if (
                typeof existingKey === "string" &&
                !assets.has(existingKey)
              ) {
                mediaStore.delete(existingKey);
              }
            }
          };

          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    });
  queue = operation;
  return operation;
}
