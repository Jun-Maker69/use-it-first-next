"use client";
import type { SavingsStats } from "../lib/kitchen.ts";

// All three graphics sit in the same 44 px box so the cards line up.
function Bars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 0.0001);
  return (
    <svg viewBox="0 0 70 44" height="44" width="100%" aria-hidden>
      {values.map((v, i) => {
        const h = v === 0 ? 3 : 5 + (v / max) * 35;
        return <rect key={i} x={2 + i * 10} y={42 - h} width="7" height={h} rx="2" className={color} opacity={v === 0 ? 0.25 : 1} />;
      })}
    </svg>
  );
}

function Ring({ percent }: { percent: number | null }) {
  const circ = 2 * Math.PI * 19;
  return (
    <svg viewBox="0 0 44 44" height="44" width="44" className="mx-auto" aria-hidden>
      <circle cx="22" cy="22" r="19" fill="none" strokeWidth="6" className="stroke-zinc-200 dark:stroke-zinc-700" />
      {percent != null && (
        <circle cx="22" cy="22" r="19" fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-emerald-500"
          strokeDasharray={`${(percent / 100) * circ} ${circ}`} transform="rotate(-90 22 22)" />
      )}
    </svg>
  );
}

const cardCls = "flex flex-1 flex-col items-center gap-1 rounded-2xl border border-zinc-200 bg-white p-2 text-center text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900";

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
          <div className="text-lg font-bold text-zinc-900 dark:text-zinc-100">{stats.rescueRate == null ? "–" : `${stats.rescueRate}%`}</div>
          <Ring percent={stats.rescueRate} />
          <div>last 7 days</div>
        </div>
      </button>
      {none && <p className="mt-1 text-center text-[11px] text-zinc-500">Use up your first food to see what you save.</p>}
    </div>
  );
}
