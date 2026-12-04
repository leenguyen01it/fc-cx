import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { albums, db, matches, media, members } from "@/db";
import { publicUrl, storageEnabled } from "./storage";

export interface MediaItem {
  id: number;
  kind: "image" | "video";
  url: string;
  thumb: string | null;
  width: number | null;
  height: number | null;
  /** Tên người upload ("Admin" khi admin upload). */
  by: string;
  /** Id người đăng (0 = admin) – để tô màu avatar. */
  byId: number;
  createdAt: string;
}

export interface AlbumView {
  id: number;
  date: string;
  matchId: number | null;
  title: string;
  items: MediaItem[];
}

async function load(where?: ReturnType<typeof eq>): Promise<AlbumView[]> {
  if (!storageEnabled()) return [];
  // Album của trận lấy ngày theo trận (admin có thể đổi ngày trận sau khi đã có ảnh)
  const day = sql<string>`coalesce(${matches.date}, ${albums.date})`;
  const list = await db
    .select({ id: albums.id, date: day, matchId: albums.matchId, title: albums.title })
    .from(albums)
    .leftJoin(matches, eq(matches.id, albums.matchId))
    .where(where)
    .orderBy(desc(day), desc(albums.id));
  if (list.length === 0) return [];
  const rows = await db
    .select({ m: media, name: members.name })
    .from(media)
    .leftJoin(members, eq(members.id, media.memberId))
    .where(and(inArray(media.albumId, list.map((a) => a.id)), eq(media.ready, true)))
    .orderBy(asc(media.createdAt), asc(media.id));
  return list.map((a) => ({
    id: a.id,
    date: a.date,
    matchId: a.matchId,
    title: a.title,
    items: rows
      .filter((r) => r.m.albumId === a.id)
      .map(({ m, name }) => ({
        id: m.id,
        kind: m.kind,
        url: publicUrl(m.key),
        thumb: m.thumbKey ? publicUrl(m.thumbKey) : null,
        width: m.width,
        height: m.height,
        by: m.byAdmin ? "Admin" : (name ?? "?"),
        byId: m.byAdmin ? 0 : (m.memberId ?? 0),
        createdAt: m.createdAt.toISOString(),
      })),
  }));
}

/** Các album có ít nhất 1 file, mới nhất trước. */
export async function getAlbums(): Promise<AlbumView[]> {
  return (await load()).filter((a) => a.items.length > 0);
}

export async function getAlbum(id: number): Promise<AlbumView | null> {
  return (await load(eq(albums.id, id)))[0] ?? null;
}

export async function getMatchAlbum(matchId: number): Promise<AlbumView | null> {
  return (await load(eq(albums.matchId, matchId)))[0] ?? null;
}

/**
 * Album để upload vào: theo trận, hoặc theo ngày.
 * Ngày có trận thì dùng luôn album của trận (trận mới nhất ngày đó).
 */
export async function findOrCreateAlbum(target: { matchId: number } | { date: string }): Promise<number | null> {
  let matchId: number | null = null;
  let date: string;
  if ("matchId" in target) {
    const [m] = await db.select({ id: matches.id, date: matches.date }).from(matches).where(eq(matches.id, target.matchId));
    if (!m) return null;
    matchId = m.id;
    date = m.date;
  } else {
    date = target.date;
    const [m] = await db
      .select({ id: matches.id })
      .from(matches)
      .where(eq(matches.date, date))
      .orderBy(desc(matches.id))
      .limit(1);
    matchId = m?.id ?? null;
  }

  if (matchId != null) {
    const [a] = await db
      .insert(albums)
      .values({ date, matchId })
      .onConflictDoUpdate({ target: albums.matchId, set: { matchId } })
      .returning({ id: albums.id });
    return a.id;
  }
  const [found] = await db
    .select({ id: albums.id })
    .from(albums)
    .where(and(eq(albums.date, date), isNull(albums.matchId)))
    .orderBy(asc(albums.id));
  if (found) return found.id;
  const [a] = await db.insert(albums).values({ date }).returning({ id: albums.id });
  return a.id;
}
