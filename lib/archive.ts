// Small, uncompressed ZIP writer/reader for our own portable backups. No executable content.
const enc = new TextEncoder();
const dec = new TextDecoder();
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
export function zipFiles(files: Map<string, Uint8Array>): Blob {
  const locals: Uint8Array[] = [];
  const centers: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const filename = enc.encode(name);
    const crc = crc32(data);
    const local = new Uint8Array(30 + filename.length + data.length);
    const v = new DataView(local.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x800, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, data.length, true);
    v.setUint32(22, data.length, true);
    v.setUint16(26, filename.length, true);
    local.set(filename, 30);
    local.set(data, 30 + filename.length);
    locals.push(local);
    const central = new Uint8Array(46 + filename.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x800, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, filename.length, true);
    c.setUint32(42, offset, true);
    central.set(filename, 46);
    centers.push(central);
    offset += local.length;
  }
  const size = centers.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.size, true);
  e.setUint16(10, files.size, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  return new Blob([...locals, ...centers, end] as BlobPart[], {
    type: "application/zip",
  });
}
export async function unzipOwnArchive(file: File) {
  if (file.size > 100 * 1024 * 1024)
    throw new Error("백업 파일은 100MB 이하여야 합니다.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const files = new Map<string, Uint8Array>();
  let offset = 0;
  while (
    offset + 30 <= bytes.length &&
    view.getUint32(offset, true) === 0x04034b50
  ) {
    if (
      view.getUint16(offset + 8, true) !== 0 ||
      view.getUint16(offset + 6, true) & 8
    )
      throw new Error("앱에서 만든 원본 백업 ZIP을 선택해 주세요.");
    const size = view.getUint32(offset + 18, true);
    const n = view.getUint16(offset + 26, true);
    const extra = view.getUint16(offset + 28, true);
    const start = offset + 30 + n + extra;
    const end = start + size;
    if (end > bytes.length || files.size > 5000)
      throw new Error("손상된 백업입니다.");
    const name = dec.decode(bytes.slice(offset + 30, offset + 30 + n));
    if (name.includes("..") || name.startsWith("/") || files.has(name))
      throw new Error("잘못된 백업 경로입니다.");
    const data = bytes.slice(start, end);
    if (crc32(data) !== view.getUint32(offset + 14, true))
      throw new Error("백업 무결성 검증에 실패했어요.");
    files.set(name, data);
    offset = end;
  }
  if (!files.size) throw new Error("백업 ZIP을 읽지 못했어요.");
  return files;
}
export async function bundleMedia(value: unknown) {
  const files = new Map<string, Uint8Array>();
  const seen = new Map<string, string>();
  async function walk(v: unknown): Promise<unknown> {
    if (
      typeof v === "string" &&
      (v.startsWith("data:image/") || v === "/sample-character.webp")
    ) {
      let path = seen.get(v);
      if (!path) {
        const index = seen.size + 1;
        const knownMime = v.startsWith("data:")
          ? v.slice(5, v.indexOf(";"))
          : "image/webp";
        const extension =
          knownMime === "image/jpeg"
            ? "jpg"
            : knownMime === "image/png"
              ? "png"
              : "webp";
        path = `assets/image-${index}.${extension}`;
        seen.set(v, path);
        const r = await fetch(v);
        if (!r.ok) throw new Error("이미지를 읽지 못했어요.");
        const blob = await r.blob();
        files.set(path, new Uint8Array(await blob.arrayBuffer()));
      }
      return { $asset: path };
    }
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (v && typeof v === "object")
      return Object.fromEntries(
        await Promise.all(
          Object.entries(v).map(async ([k, v]) => [k, await walk(v)]),
        ),
      );
    return v;
  }
  return { manifest: await walk(value), files };
}
function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function restoreManifest(
  value: unknown,
  files: Map<string, Uint8Array>,
): Promise<unknown> {
  if (value && typeof value === "object" && "$asset" in value) {
    const path = value.$asset;
    if (
      typeof path !== "string" ||
      !/^assets\/image-\d+\.(png|jpg|webp)$/.test(path) ||
      !files.has(path)
    )
      throw new Error("백업 이미지 연결이 올바르지 않아요.");
    const bytes = files.get(path)!;
    const mime = path.endsWith(".jpg")
      ? "image/jpeg"
      : path.endsWith(".png")
        ? "image/png"
        : "image/webp";
    return `data:${mime};base64,${uint8ToBase64(bytes)}`;
  }
  if (Array.isArray(value))
    return Promise.all(value.map((v) => restoreManifest(v, files)));
  if (value && typeof value === "object")
    return Object.fromEntries(
      await Promise.all(
        Object.entries(value).map(async ([k, v]) => [
          k,
          await restoreManifest(v, files),
        ]),
      ),
    );
  return value;
}
