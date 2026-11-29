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

describe("xếp hạng theo số trận thắng", () => {
  it("thắng → % thắng → số trận đá", () => {
    const order = ["8-0-2", "3-0-7", "2-1-0", "1-0-0", "0-1-3", "0-0-3", "0-0-2"];
    expect(rank(...[...order].reverse())).toEqual(order.map((id, i) => [id, i + 1]));
  });
  it("cùng số thắng: % thắng cao hơn đứng trên", () => {
    expect(rank("2-0-2", "2-0-1")).toEqual([["2-0-1", 1], ["2-0-2", 2]]);
  });
  it("cùng số trận: ít trận thua hơn đứng trên", () => {
    expect(rank("0-0-3", "0-3-0")).toEqual([["0-3-0", 1], ["0-0-3", 2]]);
    expect(rank("2-0-1", "2-1-0")).toEqual([["2-1-0", 1], ["2-0-1", 2]]);
  });
  it("bằng hết thì đồng hạng, hạng sau nhảy số", () => {
    expect(rank("2-1-0", "2-1-0", "0-0-1").map((r) => r[1])).toEqual([1, 1, 3]);
  });
});
