/** Giới hạn & kiểm tra file ảnh/video – dùng chung cho trình duyệt và server. */

export const MB = 1024 * 1024;
export const IMAGE_MAX = 10 * MB;
export const VIDEO_MAX = 100 * MB;
export const THUMB_MAX = 1 * MB;
/** Số file tối đa trong một album (chặn spam). */
export const ALBUM_MAX_FILES = 500;

/** Ảnh được thu nhỏ trên máy trước khi upload. */
export const IMAGE_MAX_EDGE = 2560;
export const THUMB_EDGE = 480;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const THUMB_TYPE = "image/webp";

export type MediaKind = "image" | "video";

export function kindOf(mime: string): MediaKind | null {
  if ((IMAGE_TYPES as readonly string[]).includes(mime)) return "image";
  if ((VIDEO_TYPES as readonly string[]).includes(mime)) return "video";
  return null;
}

export const maxSizeOf = (kind: MediaKind) => (kind === "image" ? IMAGE_MAX : VIDEO_MAX);

/** null = hợp lệ; ngược lại là lỗi để hiện cho người dùng. */
export function checkFile(mime: string, size: number): string | null {
  const kind = kindOf(mime);
  if (!kind) return "Chỉ nhận ảnh (JPG, PNG, WebP, GIF) hoặc video (MP4, MOV, WebM)";
  if (size <= 0) return "File rỗng";
  const max = maxSizeOf(kind);
  if (size > max) return `${kind === "image" ? "Ảnh" : "Video"} tối đa ${max / MB}MB`;
  return null;
}

export const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

export function formatSize(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}
