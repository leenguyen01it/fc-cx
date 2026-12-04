"use server";

import { randomBytes } from "node:crypto";
import { and, count, eq, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { albums, db, media, members } from "@/db";
import { checkMediaToken, isAdmin, mediaToken } from "@/lib/auth";
import { findOrCreateAlbum } from "@/lib/gallery";
import { ALBUM_MAX_FILES, EXT, THUMB_MAX, THUMB_TYPE, checkFile, kindOf, maxSizeOf } from "@/lib/media";
import { deleteObjects, headObject, presignPut, storageEnabled } from "@/lib/storage";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const startSchema = z.object({
  target: z.union([
    z.object({ matchId: z.number().int().positive() }),
    z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  ]),
  /** Thành viên upload; null = admin (phải đăng nhập). */
  memberId: z.number().int().positive().nullable(),
  mime: z.string().max(100),
  size: z.number().int().positive(),
  width: z.number().int().positive().max(20000).nullable(),
  height: z.number().int().positive().max(20000).nullable(),
  /** Có ảnh nhỏ kèm theo (luôn là WebP). */
  thumbSize: z.number().int().positive().max(THUMB_MAX).nullable(),
});

/** Bước 1: kiểm tra file, tạo dòng chờ và cấp link upload thẳng lên kho. */
export async function startUpload(
  input: z.input<typeof startSchema>,
): Promise<Result<{ id: number; token: string; url: string; thumbUrl: string | null }>> {
  if (!storageEnabled()) return { ok: false, error: "Chưa cấu hình kho lưu ảnh" };
  const p = startSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Dữ liệu không hợp lệ" };
  const v = p.data;
  const bad = checkFile(v.mime, v.size);
  if (bad) return { ok: false, error: bad };

  const admin = await isAdmin();
  if (v.memberId == null && !admin) return { ok: false, error: "Chọn tên của bạn trước" };
  if (v.memberId != null) {
    const [m] = await db.select({ id: members.id }).from(members).where(eq(members.id, v.memberId));
    if (!m) return { ok: false, error: "Không tìm thấy thành viên" };
  }

  await cleanupStale();
  const albumId = await findOrCreateAlbum(v.target);
  if (!albumId) return { ok: false, error: "Không tìm thấy trận" };
  const [{ n }] = await db.select({ n: count() }).from(media).where(eq(media.albumId, albumId));
  if (n >= ALBUM_MAX_FILES) return { ok: false, error: `Album đã đủ ${ALBUM_MAX_FILES} file` };

  const base = `albums/${albumId}/${Date.now().toString(36)}-${randomBytes(6).toString("base64url")}`;
  const key = `${base}.${EXT[v.mime]}`;
  const thumbKey = v.thumbSize ? `${base}-t.webp` : null;
  const [row] = await db
    .insert(media)
    .values({
      albumId,
      kind: kindOf(v.mime)!,
      key,
      thumbKey,
      mime: v.mime,
      size: v.size,
      width: v.width,
      height: v.height,
      memberId: v.memberId,
      byAdmin: v.memberId == null,
    })
    .returning({ id: media.id });

  const [url, thumbUrl] = await Promise.all([
    presignPut(key, v.mime, v.size),
    thumbKey && v.thumbSize ? presignPut(thumbKey, THUMB_TYPE, v.thumbSize) : null,
  ]);
  return { ok: true, id: row.id, token: mediaToken(row.id), url, thumbUrl };
}

const idToken = z.object({ id: z.number().int().positive(), token: z.string().max(200).optional() });

/** Bước 2: file đã lên kho → kiểm tra lại dung lượng thật rồi mới cho hiện. */
export async function finishUpload(input: z.input<typeof idToken>): Promise<Result> {
  const p = idToken.safeParse(input);
  if (!p.success || !p.data.token || !checkMediaToken(p.data.id, p.data.token))
    return { ok: false, error: "Không hợp lệ" };
  const [m] = await db.select().from(media).where(eq(media.id, p.data.id));
  if (!m) return { ok: false, error: "Không tìm thấy file" };
  if (m.ready) return { ok: true };

  const [main, thumb] = await Promise.all([headObject(m.key), m.thumbKey ? headObject(m.thumbKey) : null]);
  const okMain = main && main.size <= maxSizeOf(m.kind) && main.mime === m.mime;
  if (!okMain) {
    await removeRows([m]);
    return { ok: false, error: main ? "File không đúng loại hoặc quá dung lượng" : "Upload chưa xong" };
  }
  // Ảnh nhỏ lỗi thì bỏ, vẫn giữ file chính
  const thumbOk = !m.thumbKey || (thumb && thumb.size <= THUMB_MAX && thumb.mime === THUMB_TYPE);
  if (!thumbOk) await deleteObjects([m.thumbKey]).catch(() => {});
  await db
    .update(media)
    .set({ ready: true, size: main.size, ...(thumbOk ? {} : { thumbKey: null }) })
    .where(eq(media.id, m.id));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Xoá file: admin, hoặc máy đã upload (giữ khoá). Cũng dùng để huỷ khi upload lỗi giữa chừng. */
export async function deleteMedia(input: z.input<typeof idToken>): Promise<Result> {
  const p = idToken.safeParse(input);
  if (!p.success) return { ok: false, error: "Không hợp lệ" };
  const owner = !!p.data.token && checkMediaToken(p.data.id, p.data.token);
  if (!owner && !(await isAdmin())) return { ok: false, error: "Không có quyền xoá" };
  const [m] = await db.select().from(media).where(eq(media.id, p.data.id));
  if (!m) return { ok: true };
  await removeRows([m]);
  revalidatePath("/", "layout");
  return { ok: true };
}

const albumSchema = z.object({ id: z.number().int().positive(), title: z.string().trim().max(80) });

export async function renameAlbum(input: z.input<typeof albumSchema>): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "Không có quyền" };
  const p = albumSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Tên tối đa 80 ký tự" };
  await db.update(albums).set({ title: p.data.title }).where(eq(albums.id, p.data.id));
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteAlbum(id: number): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "Không có quyền" };
  if (!z.number().int().positive().safeParse(id).success) return { ok: false, error: "Không hợp lệ" };
  const rows = await db.select().from(media).where(eq(media.albumId, id));
  await deleteObjects(rows.flatMap((r) => [r.key, r.thumbKey]));
  await db.delete(albums).where(eq(albums.id, id));
  revalidatePath("/", "layout");
  return { ok: true };
}

async function removeRows(rows: (typeof media.$inferSelect)[]) {
  await deleteObjects(rows.flatMap((r) => [r.key, r.thumbKey])).catch(() => {});
  for (const r of rows) await db.delete(media).where(eq(media.id, r.id));
}

/** Dọn các upload bỏ dở quá 1 giờ (link ký sẵn chỉ sống 30 phút). */
async function cleanupStale() {
  const stale = await db
    .select()
    .from(media)
    .where(and(eq(media.ready, false), lt(media.createdAt, new Date(Date.now() - 60 * 60 * 1000))))
    .limit(50);
  if (stale.length) await removeRows(stale);
}
