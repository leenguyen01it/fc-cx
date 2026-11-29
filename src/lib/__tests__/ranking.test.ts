import { describe, expect, it } from "vitest";
import { computeStandings, type GameResult } from "../ranking";

/** "1,2|3" → đội A gồm 1,2; đội B gồm 3. */
const game = (scoreA: number, scoreB: number, teams: string): GameResult => {
  const [a, b] = teams.split("|").map((t) => t.split(",").filter(Boolean).map(Number));
  return {
    outcome: scoreA === scoreB ? "draw" : scoreA > scoreB ? "A" : "B",
    scoreA,
    scoreB,
    players: [
      ...a.map((memberId) => ({ memberId, team: "A" as const })),
      ...b.map((memberId) => ({ memberId, team: "B" as const })),
    ],
  };
};
const ranks = (gs: GameResult[]) => Object.fromEntries(computeStandings(gs).map((s) => [s.memberId, s.rank]));

describe("xếp hạng PPG", () => {
  it("thắng 3, hoà 1; 3 hoà đứng trên 3 thua", () => {
    const r = computeStandings([game(2, 0, "1|3"), game(1, 1, "1,2|"), game(0, 1, "1,3|"), game(1, 1, "2|"), game(0, 0, "2|"), game(0, 2, "3|")]);
    expect(r.map((s) => [s.memberId, s.played, s.ppg, s.diff])).toEqual([
      [1, 3, 4 / 3, 1],
      [2, 3, 1, 0],
      [3, 3, 0, -5],
    ]);
  });
  it("bằng điểm thì xét hiệu số (kể cả đội B)", () => {
    expect(ranks([game(0, 5, "|1"), game(1, 0, "2|"), game(0, 0, "1,2|"), game(0, 0, "1,2|")])).toEqual({ 1: 1, 2: 2 });
  });
  it("bằng điểm, bằng hiệu số thì ít thua hơn đứng trên", () => {
    // 1: 1-0-2 (3 điểm), 2: 0-3-0 (3 điểm), cùng hiệu số 0
    expect(ranks([game(2, 0, "1|"), game(0, 1, "1|"), game(0, 1, "1|"), game(0, 0, "2|"), game(0, 0, "2|"), game(0, 0, "2|")])).toEqual({ 2: 1, 1: 2 });
  });
  it("bằng hết thì đồng hạng, hạng sau nhảy số", () => {
    const g = game(1, 0, "1,2|3");
    expect(ranks([g, g, g])).toEqual({ 1: 1, 2: 1, 3: 3 });
  });
  it("dưới 3 trận: không hạng, nằm cuối; đầu mùa mới 1 trận thì vẫn xếp", () => {
    const g = game(1, 0, "1|2");
    const r = computeStandings([g, g, game(0, 1, "1|2"), game(3, 0, "9|")]);
    expect(r.map((s) => [s.memberId, s.rank])).toEqual([[1, 1], [2, 2], [9, null]]);
    expect(ranks([g])).toEqual({ 1: 1, 2: 2 });
  });
  it("loại người không thống kê (khách)", () => {
    expect(computeStandings([game(1, 0, "1|2")], (id) => id !== 2).map((s) => s.memberId)).toEqual([1]);
  });
});
