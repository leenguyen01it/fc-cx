import Link from "next/link";
import type { TeamState } from "@/lib/data";
import { rankRecords, winRate, type WinRecord } from "@/lib/ranking";
import { memberPath } from "@/lib/text";
import { ChartColumn, CircleHelp, Crown, Flame, Trophy } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { SheetButton } from "../sheet-button";
import { Avatar, Badge, Card, CardHeader, cx, Empty } from "../ui";

export function StatsTab({ state }: { state: TeamState }) {
  const stats = new Map<number, WinRecord>();
  const finished = state.bundles.filter((b) => b.split.outcome);
  for (const b of finished) {
    for (const p of b.split.players) {
      if (!p.team) continue; // chỉ ăn – không tính thành tích
      const s = stats.get(p.memberId) ?? { played: 0, w: 0, d: 0, l: 0 };
      s.played++;
      if (b.split.outcome === "draw") s.d++;
      else if (b.split.winner === p.team) s.w++;
      else s.l++;
      stats.set(p.memberId, s);
    }
  }
  if (finished.length === 0)
    return (
      <Card>
        <Empty icon={<ChartColumn />} title="Chưa có trận nào có kết quả" />
      </Card>
    );

  const rows = rankRecords(
    [...stats.entries()]
      .map(([id, s]) => ({ m: state.memberById.get(id)!, s, rate: winRate(s) }))
      .filter((r) => r.m && !r.m.guest), // không thống kê khách
  );

  const lastRank = rows.at(-1)?.rank ?? 0;
  const isLast = (rank: number) => rank > 1 && rank === lastRank;

  const topRate = rows.filter((r) => r.s.played >= 3)[0];
  const topPlayed = [...rows].sort((a, b) => b.s.played - a.s.played)[0];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Highlight icon={<Flame />} title="Chăm nhất" name={topPlayed?.m.name} value={`${topPlayed?.s.played ?? 0} trận`} />
        <Highlight
          icon={<Trophy />}
          title="Thắng nhiều nhất"
          name={topRate?.m.name}
          value={topRate ? `${Math.round(topRate.rate * 100)}%` : "≥3 trận"}
        />
      </div>
      <Card>
        <CardHeader
          icon={<ChartColumn />}
          title="Bảng thành tích"
          subtitle={`${finished.length} trận có kết quả`}
          right={
            <SheetButton
              label="Cách tính"
              icon={<CircleHelp />}
              title="Cách tính hạng"
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-brand-soft px-3 text-xs font-semibold text-brand active:scale-95 [&>svg]:size-4"
            >
              <RankingRules />
            </SheetButton>
          }
        />
        {/* Không bọc overflow: hàng tiêu đề phải dính theo trang khi cuộn */}
        <table className="tabular w-full text-sm">
          <thead className="text-xs text-muted [&_th]:sticky [&_th]:top-[env(safe-area-inset-top)] [&_th]:z-10 [&_th]:bg-card [&_th]:py-2.5 [&_th]:font-semibold [&_th]:whitespace-nowrap [&_th]:shadow-[inset_0_-1px_0_var(--line)]">
            <tr>
              <th className="pr-2 pl-3">Hạng</th>
              <th className="text-left">Cầu thủ</th>
              <th className="px-1">Trận</th>
              <th className="px-1">Thắng-Hoà-Thua</th>
              <th className="pr-4 pl-1 text-right">%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ m, s, rate, rank }) => (
              <tr key={m.id} className={cx(rank === 1 && "bg-amber-400/10")}>
                <td className="py-2 pr-2 pl-3">
                  <Rank rank={rank} last={isLast(rank)} />
                </td>
                <td className="w-full max-w-0 py-2 pr-1">
                  <Link href={memberPath(m.code)} className="flex items-center gap-2">
                    <span className="hidden sm:block">
                      <Avatar name={m.name} id={m.id} size="sm" />
                    </span>
                    <span className="min-w-0 space-y-1">
                      <span className="block leading-tight font-semibold">{m.name}</span>
                      {isLast(rank) && <Badge tone="a">Bét</Badge>}
                    </span>
                  </Link>
                </td>
                <td className="px-1 text-center">{s.played}</td>
                <td className="px-1 text-center whitespace-nowrap">
                  <span className="text-paid">{s.w}</span>-<span className="text-muted">{s.d}</span>-
                  <span className="text-team-a">{s.l}</span>
                </td>
                <td className="py-2 pr-4 pl-1 text-right text-xs text-muted">{Math.round(rate * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function RankingRules() {
  const order = ["% thắng cao hơn", "Nhiều trận thắng hơn", "Ít trận thua hơn", "Đá nhiều trận hơn", "Bằng hết thì đồng hạng"];
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-brand-soft p-3 text-center">
        <p className="font-bold text-brand">% = số trận thắng ÷ số trận đã đá</p>
        <p className="tabular mt-1 text-sm text-muted">2 thắng, 1 hoà: 2 ÷ 3 ≈ 67%</p>
      </div>
      <div>
        <p className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">Thứ tự xét hạng</p>
        <ol className="space-y-2">
          {order.map((text, i) => (
            <li key={text} className="flex items-center gap-3 text-sm font-semibold">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-card-2 text-xs font-bold text-muted">
                {i + 1}
              </span>
              {text}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Pháo hoa hạng nhất: 14 tia toả đều, so le xa/gần. */
const SPARK_COLORS = ["bg-amber-400", "bg-team-a", "bg-team-b", "bg-paid", "bg-brand"];
const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * 2 * Math.PI;
  const dist = i % 2 ? 26 : 38;
  return {
    color: SPARK_COLORS[i % SPARK_COLORS.length],
    style: {
      "--x": `${Math.round(Math.cos(angle) * dist)}px`,
      "--y": `${Math.round(Math.sin(angle) * dist)}px`,
    } as CSSProperties,
  };
});

/** Vàng / bạc / đồng cho top 3, đỏ cho hạng bét, còn lại trung tính. */
function rankStyle(rank: number, last: boolean) {
  if (rank === 1) return "bg-amber-400 text-amber-950 shadow-sm ring-2 ring-amber-400/30";
  if (last) return "bg-team-a-soft text-team-a";
  if (rank === 2) return "bg-slate-300 text-slate-800 shadow-sm";
  if (rank === 3) return "bg-amber-700 text-white shadow-sm";
  return "border border-line bg-card-2 text-muted";
}

function Rank({ rank, last }: { rank: number; last: boolean }) {
  const first = rank === 1;
  return (
    <span
      className={cx(
        "relative mx-auto flex size-7 items-center justify-center rounded-full text-xs font-bold",
        rankStyle(rank, last),
      )}
    >
      {first && (
        <>
          <span className="pointer-events-none absolute inset-0" aria-hidden>
            {SPARKS.map((p, i) => (
              <span key={i} className={cx("rank-spark", p.color)} style={p.style} />
            ))}
          </span>
          <span className="absolute inset-0 overflow-hidden rounded-full bg-amber-400" aria-hidden>
            <span className="rank-shine absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
          </span>
          <Crown className="rank-crown absolute -top-2.5 size-3.5 fill-amber-400 text-amber-600" aria-hidden />
        </>
      )}
      <span className="relative">{rank}</span>
    </span>
  );
}

function Highlight({ icon, title, name, value }: { icon: ReactNode; title: string; name?: string; value: string }) {
  return (
    <Card className="p-3 text-center shadow-lg shadow-black/5">
      <span className="mx-auto flex size-10 items-center justify-center rounded-2xl bg-brand-soft text-brand [&>svg]:size-5">
        {icon}
      </span>
      <p className="mt-2 text-[11px] font-semibold text-muted">{title}</p>
      <p className="truncate text-sm font-bold">{name ?? "—"}</p>
      <p className="tabular text-xs text-muted">{value}</p>
    </Card>
  );
}
