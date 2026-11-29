/** Thành tích một người: số trận đá, thắng, hoà, thua. */
export interface WinRecord {
  played: number;
  w: number;
  d: number;
  l: number;
}

export const winRate = (s: WinRecord) => (s.played ? s.w / s.played : 0);

/** Nhiều trận thắng → % thắng → đá nhiều trận → ít trận thua. 0 = đồng hạng. */
export const compareRecords = (a: WinRecord, b: WinRecord) =>
  b.w - a.w || winRate(b) - winRate(a) || b.played - a.played || a.l - b.l;

/** Sắp xếp và gắn hạng; đồng hạng thì hạng sau nhảy số (1, 1, 3). */
export function rankRecords<T extends { s: WinRecord }>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => compareRecords(a.s, b.s));
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((x) => compareRecords(x.s, r.s) === 0) + 1 }));
}
