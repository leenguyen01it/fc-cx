"use client";

import { deleteMedia, finishUpload, startUpload } from "@/app/gallery-actions";
import { IMAGE_MAX_EDGE, THUMB_EDGE, THUMB_TYPE, checkFile, kindOf } from "@/lib/media";

export type UploadTarget = { matchId: number } | { date: string };

/* ---------- Khoá xoá file của chính mình (lưu trên máy) ---------- */

const KEY = "ttb:my-media";
const EVENT = "ttb:my-media-change";

export function myTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function saveToken(id: number, token: string | null) {
  try {
    const all = myTokens();
    if (token) all[id] = token;
    else delete all[id];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeTokens(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export async function removeMine(id: number) {
  const r = await deleteMedia({ id, token: myTokens()[id] });
  if (r.ok) saveToken(id, null);
  return r;
}

/* ---------- Chuẩn bị file ---------- */

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((res) => canvas.toBlob(res, type, quality));
}

function draw(src: CanvasImageSource, w: number, h: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Khung hình đầu của video làm ảnh nhỏ; trình duyệt không đọc được thì bỏ qua. */
function videoFrame(file: File): Promise<{ thumb: Blob | null; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    let done = false;
    const finish = (r: Awaited<ReturnType<typeof videoFrame>>) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(r);
    };
    const timer = setTimeout(() => finish(null), 8000);
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    };
    v.onseeked = async () => {
      clearTimeout(timer);
      if (!v.videoWidth) return finish(null);
      const thumb = await toBlob(draw(v, v.videoWidth, v.videoHeight, THUMB_EDGE), THUMB_TYPE, 0.75);
      finish({ thumb, width: v.videoWidth, height: v.videoHeight });
    };
    v.onerror = () => finish(null);
    v.src = url;
  });
}

interface Prepared {
  body: Blob;
  mime: string;
  thumb: Blob | null;
  width: number | null;
  height: number | null;
}

async function prepare(file: File): Promise<Prepared | string> {
  // iPhone đôi khi không ghi loại file → đoán theo đuôi
  const mime =
    file.type ||
    ({ mov: "video/quicktime", mp4: "video/mp4", jpg: "image/jpeg", jpeg: "image/jpeg" } as Record<string, string>)[
      file.name.split(".").pop()?.toLowerCase() ?? ""
    ] ||
    "";
  const isHeic = /image\/hei[cf]/.test(mime) || /\.hei[cf]$/i.test(file.name);

  if (kindOf(mime) === "video") {
    const bad = checkFile(mime, file.size);
    if (bad) return bad;
    const f = await videoFrame(file);
    return { body: file, mime, thumb: f?.thumb ?? null, width: f?.width ?? null, height: f?.height ?? null };
  }

  if (kindOf(mime) !== "image" && !isHeic) return checkFile(mime, file.size) ?? "File không hợp lệ";

  // Ảnh động giữ nguyên
  if (mime === "image/gif") {
    const bad = checkFile(mime, file.size);
    return bad ?? { body: file, mime, thumb: null, width: null, height: null };
  }

  // Ảnh: thu nhỏ + chuyển JPEG (bỏ luôn thông tin vị trí trong ảnh), kèm ảnh nhỏ cho lưới
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return isHeic ? "Máy này không đọc được ảnh HEIC – chọn ảnh JPG" : "Không đọc được ảnh";
  }
  const big = await toBlob(draw(bmp, bmp.width, bmp.height, IMAGE_MAX_EDGE), "image/jpeg", 0.85);
  const thumb = await toBlob(draw(bmp, bmp.width, bmp.height, THUMB_EDGE), THUMB_TYPE, 0.75);
  const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  bmp.close();
  if (!big) return "Không đọc được ảnh";
  const bad = checkFile("image/jpeg", big.size);
  if (bad) return bad;
  return { body: big, mime: "image/jpeg", thumb: thumb && thumb.type === THUMB_TYPE ? thumb : null, width, height };
}

/* ---------- Upload ---------- */

function put(url: string, body: Blob, mime: string, onProgress?: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", mime);
    x.upload.onprogress = (e) => onProgress?.(e.loaded);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`HTTP ${x.status}`)));
    x.onerror = () => reject(new Error("Mất kết nối"));
    x.send(body);
  });
}

/**
 * Upload 1 file: chuẩn bị → xin link → đẩy lên kho → xác nhận.
 * onProgress nhận tỉ lệ 0..1. Trả về lỗi (chuỗi) hoặc null khi xong.
 */
export async function uploadOne(
  file: File,
  target: UploadTarget,
  memberId: number | null,
  onProgress: (ratio: number) => void,
): Promise<string | null> {
  const p = await prepare(file);
  if (typeof p === "string") return p;

  const s = await startUpload({
    target,
    memberId,
    mime: p.mime,
    size: p.body.size,
    width: p.width,
    height: p.height,
    thumbSize: p.thumb?.size ?? null,
  }).catch(() => ({ ok: false as const, error: "Mất kết nối" }));
  if (!s.ok) return s.error;
  saveToken(s.id, s.token);

  const total = p.body.size + (p.thumb?.size ?? 0);
  try {
    if (s.thumbUrl && p.thumb) await put(s.thumbUrl, p.thumb, THUMB_TYPE);
    const base = p.thumb?.size ?? 0;
    onProgress(base / total);
    await put(s.url, p.body, p.mime, (n) => onProgress((base + n) / total));
  } catch {
    await removeMine(s.id).catch(() => {});
    return "Upload lỗi – thử lại";
  }
  const f = await finishUpload({ id: s.id, token: s.token }).catch(() => ({ ok: false as const, error: "Mất kết nối" }));
  if (!f.ok) {
    saveToken(s.id, null);
    return f.error;
  }
  onProgress(1);
  return null;
}
