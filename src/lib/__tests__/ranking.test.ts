import { describe, expect, it } from "vitest";
import { rankRecords } from "../ranking";

/** "2-1-0" = 2 thắng 1 hoà 0 thua → ["2-1-0", hạng] theo thứ tự bảng. */
const rank = (...recs: string[]) =>
  rankRecords(
    recs.map((id) => {
      const [w, d, l] = id.split("-").map(Number);
      return { id, s: { w, d, l, played: w + d + l } };
    }),
  ).map((r) => [r.id, r.rank]);

describe("xếp hạng theo % thắng", () => {
  it("% thắng cao hơn đứng trên", () => {
    expect(rank("1-0-1", "2-1-0")).toEqual([["2-1-0", 1], ["1-0-1", 2]]);
  });
  it("cùng %: nhiều trận thắng hơn đứng trên", () => {
    expect(rank("1-0-1", "2-0-2")).toEqual([["2-0-2", 1], ["1-0-1", 2]]);
  });
  it("cùng số thắng: ít trận thua hơn đứng trên", () => {
    expect(rank("0-0-3", "0-0-2")).toEqual([["0-0-2", 1], ["0-0-3", 2]]);
    expect(rank("0-0-3", "0-3-0")).toEqual([["0-3-0", 1], ["0-0-3", 2]]);
  });
  it("cùng số thua: đá nhiều trận hơn đứng trên", () => {
    expect(rank("0-0-2", "0-1-2")).toEqual([["0-1-2", 1], ["0-0-2", 2]]);
  });
  it("bằng hết thì đồng hạng, hạng sau nhảy số", () => {
    expect(rank("2-1-0", "2-1-0", "0-0-1").map((r) => r[1])).toEqual([1, 1, 3]);
  });
});
