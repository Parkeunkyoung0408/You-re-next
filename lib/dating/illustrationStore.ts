"use client";

const DB_NAME = "next-is-you-media";
const DB_VERSION = 1;
const STORE_NAME = "novel_illustrations";
export const IDB_PREFIX = "idb://";

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function buildIllustrationIdbRef(
  bookId: string,
  chapterNumber: number,
): string {
  return `${IDB_PREFIX}${bookId}:${chapterNumber}`;
}

export async function saveNovelIllustrationToIdb(
  bookId: string,
  chapterNumber: number,
  dataUrl: string,
): Promise<string> {
  const ref = buildIllustrationIdbRef(bookId, chapterNumber);
  const db = await openMediaDb();
  if (!db) return dataUrl;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(dataUrl, ref);
      tx.oncomplete = () => resolve(ref);
      tx.onerror = () => resolve(dataUrl);
    } catch {
      resolve(dataUrl);
    }
  });
}

export async function loadNovelIllustrationFromIdb(
  ref: string,
): Promise<string | null> {
  if (!ref.startsWith(IDB_PREFIX)) return ref;
  const db = await openMediaDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(ref);
      req.onsuccess = () =>
        resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
