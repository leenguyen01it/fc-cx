import { Drumstick, Scale, Users, Utensils, type LucideIcon } from "lucide-react";
import type { Outcome, SplitItem } from "./split";
import { RULE_LABELS } from "./presets";

export const RULE_ICONS: Record<SplitItem["rule"], LucideIcon> = {
  ratio: Scale,
  eaters: Utensils,
  all: Users,
  bet: Drumstick,
};

export const RULE_HINTS: Record<SplitItem["rule"], string> = {
  ratio: "Tiền sân: đội thua trả nhiều hơn (7/3, 5/5…)",
  eaters: "Tiền ăn: chỉ bổ đầu người đi ăn, không ăn không phải trả",
  all: "Mọi người có mặt chia đều (nước, áo…)",
  bet: "Bia, gà…: một đội chịu toàn bộ",
};

export function ruleDescription(
  item: Pick<SplitItem, "rule" | "loserPct" | "bearer" | "includeNonEaters" | "drawMode" | "eatersOnly" | "deductFood">,
  /** Đã có kết quả: chỉ ghi kèo thực tế áp dụng (VD "7/3" hoặc "50/50"). */
  outcome: Outcome | null = null,
) {
  if (outcome && (item.rule === "ratio" || item.rule === "bet")) {
    const suffix = item.rule === "ratio" ? (item.eatersOnly ? " · người ăn" : "") : item.deductFood ? " · trừ vào tiền ăn" : "";
    const onlyEat = item.rule === "bet" && !item.includeNonEaters ? " (chỉ người có ăn)" : "";
    if (outcome === "draw") return `Hoà · ${item.drawMode === "half" ? "50/50" : "chia đều"}${onlyEat}${suffix}`;
    if (item.rule === "bet") return `${item.bearer === "loser" ? "Đội thua" : "Đội thắng"} chịu${onlyEat}${suffix}`;
    const l = item.loserPct;
    if (l === 100) return `Đội thua bao hết${suffix}`;
    if (l === 0) return `Đội thắng bao hết${suffix}`;
    return `${l === 50 ? "50/50" : `Thua ${l / 10} · thắng ${(100 - l) / 10}`}${suffix}`;
  }
  const draw = item.drawMode === "half" ? "hoà: mỗi đội 50%" : "hoà: chia đều";
  switch (item.rule) {
    case "ratio": {
      const who = item.eatersOnly ? " · người ăn" : "";
      return item.loserPct === 100
        ? `Đội thua bao hết${who} · ${draw}`
        : item.loserPct === 0
          ? `Đội thắng bao hết${who} · ${draw}`
          : item.loserPct === 50
          ? `Mỗi đội 50%${who}`
          : `Thua ${item.loserPct}% · thắng ${100 - item.loserPct}%${who} · ${draw}`;
    }
    case "bet":
      return `${item.bearer === "loser" ? "Đội thua" : "Đội thắng"} chịu${
        item.includeNonEaters ? "" : " (chỉ người có ăn)"
      }${item.deductFood ? " · trừ vào tiền ăn" : ""} · ${draw}`;
    default:
      return RULE_LABELS[item.rule];
  }
}
