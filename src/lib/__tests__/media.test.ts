import { describe, expect, it } from "vitest";
import { MB, checkFile, kindOf } from "../media";

describe("giới hạn file ảnh/video", () => {
  it("nhận ảnh ≤ 10MB, video ≤ 100MB", () => {
    expect(checkFile("image/jpeg", 10 * MB)).toBeNull();
    expect(checkFile("image/jpeg", 10 * MB + 1)).toBe("Ảnh tối đa 10MB");
    expect(checkFile("video/quicktime", 100 * MB)).toBeNull();
    expect(checkFile("video/mp4", 100 * MB + 1)).toBe("Video tối đa 100MB");
  });
  it("từ chối loại file khác và file rỗng", () => {
    expect(kindOf("application/pdf")).toBeNull();
    expect(checkFile("application/pdf", 1000)).toMatch(/Chỉ nhận/);
    expect(checkFile("image/png", 0)).toBe("File rỗng");
  });
});
