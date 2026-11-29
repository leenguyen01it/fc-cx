import type { Outcome, Team } from "./split";

/** Đá dưới số trận này thì chưa xếp hạng (đầu mùa chưa đủ trận thì lấy số trận đã có). */
export const MIN_RANKED_GAMES = 3;

export interface GameResult {
  outcome: Outcome;
  scoreA: number;
  scoreB: number;
  players: { memberId: number; team: Team }[];
}

export interface Standing {
  memberId: number;
  played: number;
  w: number;
  d: number;
  l: number;
  /** Hiệu số bàn thắng các trận đã đá. */
  diff: number;
  /** Điểm trung bình mỗi trận: thắng 3, hoà 1, thua 0. */
  ppg: number;
  /** null = chưa đủ trận để xếp hạng. */
  rank: number | null;
}

/**
 * Xếp hạng theo điểm trung bình mỗi trận → hiệu số → ít thua hơn; bằng hết thì đồng hạng.
 * Người chưa đủ trận nằm cuối, không có hạng.
 */
export function computeStandings(games: GameResult[], include: (memberId: number) => boolean = () => true): Standing[] {
  const by = new Map<number, Standing>();
  for (const g of games) {
    for (const p of g.players) {
      if (!include(p.memberId)) continue;
      const s = by.get(p.memberId) ?? { memberId: p.memberId, played: 0, w: 0, d: 0, l: 0, diff: 0, ppg: 0, rank: null };
      s.played++;
      if (g.outcome === "draw") s.d++;
      else if (g.outcome === p.team) s.w++;
      else s.l++;
      s.diff += p.team === "A" ? g.scoreA - g.scoreB : g.scoreB - g.scoreA;
      s.ppg = (s.w * 3 + s.d) / s.played;
      by.set(p.memberId, s);
    }
  }
  const min = Math.min(MIN_RANKED_GAMES, games.length);
  const cmp = (a: Standing, b: Standing) => b.ppg - a.ppg || b.diff - a.diff || a.l - b.l;
  const all = [...by.values()].sort(cmp);
  const ranked = all.filter((s) => s.played >= min);
  for (const s of ranked) s.rank = ranked.findIndex((x) => cmp(x, s) === 0) + 1;
  return [...ranked, ...all.filter((s) => s.played < min)];
}
