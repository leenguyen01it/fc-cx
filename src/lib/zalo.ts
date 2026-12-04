import { DEFAULT_TEAM_NAMES, netAmount, settledTotal, splitFormula, sponsorThanks, summarizeTotals, teamName, type SplitResult, type TeamNames } from "./split";
import { formatDate, formatK } from "./text";

export interface ZaloMatchInput {
  teamName: string;
  date: string;
  venue: string;
  scoreA: number | null;
  scoreB: number | null;
  split: SplitResult;
  names: Map<number, string>;
  teamNames?: TeamNames;
  /** Link trận trên trang đội – in ở cuối để mọi người xem số tiền và kiểm tra đã đóng chưa. */
  link?: string;
}

const payLine = (link?: string) => (link ? ["", `👀 Xem số tiền & kiểm tra đã đóng chưa: ${link}`] : []);

const drawText = (b: SplitResult["items"][number]) => `hoà, ${b.item.drawMode === "half" ? "50/50" : "chia đều"}`;

const RULE_TEXT: Record<string, (i: SplitResult["items"][number], draw: boolean) => string> = {
  ratio: (b, draw) => {
    if (draw) return drawText(b);
    const l = b.item.loserPct;
    if (l === 100) return "đội thua trả";
    if (l === 0) return "đội thắng trả";
    if (l === 50) return "50/50";
    // 7/3 = thua 7 phần; đội thắng trả nhiều hơn thì ghi rõ
    return l > 50 ? `${l / 10}/${10 - l / 10}` : `thắng ${(100 - l) / 10} · thua ${l / 10}`;
  },
  eaters: (b) => `bổ đầu ${b.groups[0]?.count ?? 0} người đi ăn`,
  all: () => "chia đều",
  bet: (b, draw) => `${draw ? drawText(b) : b.item.bearer === "loser" ? "đội thua" : "đội thắng"}${b.item.deductFood ? ", trừ vào tiền ăn" : ""}`,
};

export function buildSummaryText(m: ZaloMatchInput): string {
  const { split, names } = m;
  const tn = m.teamNames ?? DEFAULT_TEAM_NAMES;
  const d = formatDate(m.date);
  const nm = (id: number) => names.get(id) ?? "?";
  const teamNames = (t: "A" | "B") =>
    split.players.filter((p) => p.team === t).map((p) => nm(p.memberId)).join(", ");

  const lines: string[] = [];
  const score = m.scoreA != null && m.scoreB != null ? `${teamName("A", tn)} ${m.scoreA}–${m.scoreB} ${teamName("B", tn)}` : "";
  lines.push(`⚽ ${m.teamName.toUpperCase()} · TRẬN ${d.short}${score ? ` – ${score}` : ""}`);
  lines.push("");

  if (split.teamless) {
    lines.push(`⚽ Đá: ${teamNames("A")}`);
  } else if (split.outcome === "draw") {
    lines.push(`🤝 Hòa`);
    lines.push(`🔴 ${teamName("A", tn)}: ${teamNames("A")}`);
    lines.push(`🔵 ${teamName("B", tn)}: ${teamNames("B")}`);
  } else if (split.winner && split.loser) {
    lines.push(`🏆 Thắng (${teamName(split.winner, tn)}): ${teamNames(split.winner)}`);
    lines.push(`😢 Thua (${teamName(split.loser, tn)}): ${teamNames(split.loser)}`);
  }
  const eatOnly = split.players.filter((p) => !p.team && !p.pending).map((p) => nm(p.memberId));
  if (eatOnly.length) lines.push(`🍽 Chỉ ăn: ${eatOnly.join(", ")}`);
  const pend = split.players.filter((p) => p.pending).map((p) => nm(p.memberId));
  if (pend.length) lines.push(`❓ Chưa chọn đội: ${pend.join(", ")}`);
  lines.push("");

  // Mỗi khoản 1 dòng, kèm phép chia từng nhóm như phần Tổng kết trận
  for (const b of split.items.filter((b) => b.item.amount > 0)) {
    const net = netAmount(b.item);
    const minus = [
      net < b.item.amount ? `${formatK(b.item.amount - net)} ủng hộ` : "",
      b.deducted > 0 ? `${formatK(b.deducted)} kèo` : "",
    ].filter(Boolean);
    const money = [formatK(b.item.amount), ...minus].join(" − ");
    lines.push(`💰 ${b.item.name} ${money} (${RULE_TEXT[b.item.rule](b, split.outcome === "draw")})`);
    for (const g of b.groups) lines.push(`   • ${g.label}: ${splitFormula(g)}`);
  }
  for (const t of sponsorThanks(split)) {
    lines.push(`🎁 Cảm ơn ${t.name} đã ủng hộ ${formatK(t.amount)} ${t.items.join(", ").toLowerCase()}!`);
  }

  // Mỗi nhóm (đội thua / đội thắng / chỉ ăn) cách nhau 1 dòng cho dễ đọc
  for (const t of summarizeTotals(split, tn)) {
    lines.push("");
    lines.push(`👉 ${t.label}: ${formatK(t.common)}/người`);
    for (const e of t.exceptions) {
      lines.push(`👉 ${nm(e.memberId)}${e.reason ? ` (${e.reason})` : ""}: ${formatK(e.total)}`);
    }
  }

  // Trả hộ: người dẫn khách chuyển luôn phần của khách → ghi rõ tổng phải chuyển
  const hosts = split.players.filter((p) => p.covered > 0);
  if (hosts.length) {
    lines.push("");
    lines.push("🤝 Trả hộ:");
  }
  for (const h of hosts) {
    const guests = split.players
      .filter((g) => g.payerId === h.memberId)
      .map((g) => `${nm(g.memberId)} ${formatK(g.total)}`);
    const total = settledTotal(h);
    if (total != null) {
      lines.push(`👉 ${nm(h.memberId)}: ${formatK(total)} (mình ${formatK(h.total)} + ${guests.join(" + ")})`);
    } else if (h.choices) {
      // Chưa chọn đội, 2 đội khác mức: báo cả 2 mức
      lines.push(
        `👉 ${nm(h.memberId)}: ${teamName("A", tn)} ${formatK(h.choices.A)} / ${teamName("B", tn)} ${formatK(h.choices.B)} (gồm ${guests.join(" + ")})`,
      );
    } else lines.push(`👉 ${nm(h.memberId)}: mình + ${guests.join(" + ")}`);
  }

  lines.push(...payLine(m.link));
  return lines.join("\n");
}

export function buildReminderText(
  teamName: string,
  date: string,
  unpaid: { name: string; remaining: number | null }[],
  link?: string,
): string {
  const d = formatDate(date);
  if (unpaid.length === 0) return `✅ ${teamName} · Trận ${d.short}: mọi người đã trả đủ. Cảm ơn cả nhà!`;
  const lines = [
    `⏰ NHẮC ĐÓNG TIỀN · ${teamName.toUpperCase()} · TRẬN ${d.short}`,
    `Còn ${unpaid.length} người chưa đóng:`,
    ...unpaid.map((u) => `• ${u.name}: ${u.remaining == null ? "chọn đội để xem số tiền" : formatK(u.remaining)}`),
    ...payLine(link),
  ];
  return lines.join("\n");
}
