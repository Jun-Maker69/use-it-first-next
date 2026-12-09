"use client";
import type { SavingsStats } from "../lib/kitchen.ts";

function Bars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 0.0001);
  return (
    <svg viewBox="0 0 70 34" width="100%" height="34" aria-hidden>
      {values.map((v, i) => {
        const h = v === 0 ? 3 : 4 + (v / max) * 26;
        return <rect key={i} x={2 + i * 10} y={32 - h} width="7" height={h} rx="2" className={color} opacity={v === 0 ? 0.25 : 1} />;
      })}
    </svg>
  );
}

function Ring({ percent }: { percent: number | null }) {
  const circ = 2 * Math.PI * 22;
  return (
    <svg viewBox="0 0 60 60" width="100%" height="46" aria-hidden>
      <circle cx="30" cy="30" r="22" fill="none" strokeWidth="7" className="stroke-zinc-200 dark:stroke-zinc-700" />
      {percent != null && (
        <circle cx="30" cy="30" r="22" fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-emerald-500"
          strokeDasharray={`${(percent / 100) * circ} ${circ}`} transform="rotate(-90 30 30)" />
      )}
      <text x="30" y="34" textAnchor="middle" fontSize="13" fontWeight="700" className="fill-current">{percent == null ? "–" : `${percent}%`}</text>
    </svg>
  );
}

const cardCls = "flex-1 rounded-2xl border border-zinc-200 bg-white p-2 text-center text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900";

export function SavingsCards({ stats, onOpen }: { stats: SavingsStats; onOpen: () => void }) {
  const none = stats.allTime.used + stats.allTime.thrown === 0;
  return (
    <div>
      <button onClick={onOpen} className="flex w-full gap-2" aria-label="Savings this week. Tap for all-time totals">
        <div className={cardCls}>
          💰 Saved
          <div className="text-lg font-bold text-zinc-900 dark:text-zinc-100">${stats.week.usd.toFixed(2)}</div>
          <Bars values={stats.days.map((d) => d.usd)} color="fill-emerald-500" />
          <div>last 7 days</div>
        </div>
        <div className={cardCls}>
          🌍 Rescued
          <div className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{stats.week.kg.toFixed(1)} kg</div>
          <Bars values={stats.days.map((d) => d.kg)} color="fill-sky-500" />
          <div>last 7 days</div>
        </div>
        <div className={cardCls}>
          ♻️ Used up
          <Ring percent={stats.rescueRate} />
          <div>{stats.week.used} used · {stats.week.thrown} thrown</div>
        </div>
      </button>
      <p className="mt-1 text-center text-[11px] text-zinc-500">
        {none ? "Use up your first food to see what you save." : "Estimated, from food you added."}
      </p>
    </div>
  );
}
