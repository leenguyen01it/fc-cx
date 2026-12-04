import "server-only";
import {
  DeleteObjectsCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Kho lưu ảnh/video: Cloudflare R2 (giao diện S3).
 * File đi thẳng từ trình duyệt lên R2 bằng link ký sẵn – không qua server Vercel (giới hạn ~4.5MB/request).
 */
const env = () => ({
  accountId: process.env.R2_ACCOUNT_ID ?? "",
  accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  bucket: process.env.R2_BUCKET ?? "",
  publicUrl: (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, ""),
});

export function storageEnabled(): boolean {
  const e = env();
  return !!(e.accountId && e.accessKeyId && e.secretAccessKey && e.bucket && e.publicUrl);
}

let client: S3Client | undefined;
function s3() {
  const e = env();
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${e.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: e.accessKeyId, secretAccessKey: e.secretAccessKey },
    // R2 không hỗ trợ checksum mặc định mới của SDK trên link ký sẵn
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

/** URL công khai để xem file. */
export const publicUrl = (key: string) => `${env().publicUrl}/${key}`;

/** Link PUT ký sẵn, khoá cứng loại file và dung lượng (trình duyệt gửi khác là R2 từ chối). */
export function presignPut(key: string, mime: string, size: number): Promise<string> {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: env().bucket,
      Key: key,
      ContentType: mime,
      ContentLength: size,
    }),
    { expiresIn: 60 * 30, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

/** Thông tin file đã lên kho; null = chưa có. */
export async function headObject(key: string): Promise<{ size: number; mime: string } | null> {
  try {
    const r = await s3().send(new HeadObjectCommand({ Bucket: env().bucket, Key: key }));
    return { size: r.ContentLength ?? 0, mime: r.ContentType ?? "" };
  } catch {
    return null;
  }
}

export async function deleteObjects(keys: (string | null | undefined)[]) {
  const list = keys.filter((k): k is string => !!k);
  // DeleteObjects nhận tối đa 1000 key mỗi lần
  for (let i = 0; i < list.length; i += 1000) {
    await s3().send(
      new DeleteObjectsCommand({
        Bucket: env().bucket,
        Delete: { Objects: list.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
      }),
    );
  }
}
