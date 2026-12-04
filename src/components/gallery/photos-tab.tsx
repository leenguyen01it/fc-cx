/* eslint-disable @next/next/no-img-element -- ảnh nằm trên R2 */
import { ChevronLeft, ChevronRight, Images, Play } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { AlbumView } from "@/lib/gallery";
import { formatDate } from "@/lib/text";
import { Card, CardHeader, Empty } from "../ui";
import { AlbumAdmin, DateUpload } from "./album-tools";
import { MediaGrid } from "./media-grid";
import { UploadButton } from "./upload-button";

type Members = { id: number; name: string }[];

export function albumTitle(a: Pick<AlbumView, "title" | "date" | "matchId">) {
  const d = formatDate(a.date);
  return a.title || `${a.matchId ? "Trận" : "Ngày"} ${d.weekday}, ${d.full}`;
}

const countText = (a: AlbumView) => {
  const v = a.items.filter((x) => x.kind === "video").length;
  const p = a.items.length - v;
  return [p && `${p} ảnh`, v && `${v} video`].filter(Boolean).join(" · ");
};

/** Tab "Ảnh": danh sách album, mới nhất trước. */
export function PhotosTab({ albums, members, admin }: { albums: AlbumView[]; members: Members; admin: boolean }) {
  return (
    <div className="space-y-3">
      <Card className="p-4">
        <DateUpload members={members} admin={admin} />
      </Card>
      {albums.length === 0 ? (
        <Card>
          <Empty icon={<Images />} title="Chưa có ảnh nào" />
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {albums.map((a, i) => {
            const cover = a.items.find((x) => x.thumb || x.kind === "image") ?? a.items[0];
            return (
              <li key={a.id} className="photo-in" style={{ "--i": i } as CSSProperties}>
                <Link
                  href={`/?tab=anh&album=${a.id}`}
                  className="group block overflow-hidden rounded-3xl border border-line bg-card transition duration-200 active:scale-[0.97] [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-lg"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-card-2">
                    {cover.thumb || cover.kind === "image" ? (
                      <img
                        src={cover.thumb ?? cover.url}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover:scale-105"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center text-muted">
                        <Play className="size-8" />
                      </span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-bold">{albumTitle(a)}</p>
                    <p className="text-xs text-muted">{countText(a)}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Xem một album. */
export function AlbumPage({ album, members, admin }: { album: AlbumView; members: Members; admin: boolean }) {
  return (
    <div className="space-y-3">
      <Link href="/?tab=anh" className="inline-flex items-center gap-1 text-sm font-semibold text-muted">
        <ChevronLeft className="size-4" /> Tất cả album
      </Link>
      <Card>
        <CardHeader
          icon={<Images />}
          title={albumTitle(album)}
          subtitle={countText(album) || "Chưa có ảnh"}
          right={admin && <AlbumAdmin id={album.id} title={album.title} />}
        />
        <div className="space-y-3 px-4 pb-4">
          {album.matchId && (
            <Link href={`/?tran=${album.matchId}`} className="flex items-center justify-between rounded-2xl bg-card-2 px-3 py-2.5 text-sm font-semibold">
              Xem trận
              <ChevronRight className="size-4 text-muted" />
            </Link>
          )}
          <UploadButton
            target={album.matchId ? { matchId: album.matchId } : { date: album.date }}
            members={members}
            admin={admin}
          />
          {album.items.length > 0 && <MediaGrid items={album.items} admin={admin} />}
        </div>
      </Card>
    </div>
  );
}

/** Thẻ ảnh trong trang trận: vài ảnh đầu + nút thêm. */
export function MatchPhotos({
  matchId,
  album,
  members,
  admin,
}: {
  matchId: number;
  album: AlbumView | null;
  members: Members;
  admin: boolean;
}) {
  const items = album?.items ?? [];
  return (
    <Card>
      <CardHeader
        icon={<Images />}
        title="Ảnh & video"
        subtitle={album && items.length ? countText(album) : undefined}
        right={
          album && items.length > 6 ? (
            <Link href={`/?tab=anh&album=${album.id}`} className="text-sm font-semibold text-brand">
              Xem tất cả
            </Link>
          ) : undefined
        }
      />
      <div className="space-y-3 px-4 pb-4">
        {items.length > 0 && <MediaGrid items={items} admin={admin} limit={6} />}
        <UploadButton target={{ matchId }} members={members} admin={admin} />
      </div>
    </Card>
  );
}
