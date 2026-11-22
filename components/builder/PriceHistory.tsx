'use client';

import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BuildComponent } from '@/lib/store';

type Point = { date: string; price: number };

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const monthName = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });

/** Change vs MSRP, e.g. +210%. Returns null when there is nothing to compare. */
export function priceDelta(part: BuildComponent) {
  if (!part.msrp) return null;
  return Math.round(((part.price - part.msrp) / part.msrp) * 100);
}

export function DeltaBadge({ part, className = '' }: { part: BuildComponent; className?: string }) {
  const delta = priceDelta(part);
  if (delta == null || delta === 0) return null;
  const up = delta > 0;
  return (
    <span className={`rounded px-1 text-[10px] font-semibold tabular-nums ${up ? 'bg-red-500/15 text-red-500' : 'bg-emerald-500/15 text-emerald-500'} ${className}`}
      title={`${up ? 'Above' : 'Below'} launch MSRP of ${usd(part.msrp!)}`}>
      {up ? '▲' : '▼'} {Math.abs(delta)}% vs MSRP
    </span>
  );
}

/** Tiny trend line for list rows. */
export function Sparkline({ points, width = 84, height = 24 }: { points?: Point[]; width?: number; height?: number }) {
  if (!points || points.length < 2) return null;
  const prices = points.map(p => p.price);
  const min = Math.min(...prices), max = Math.max(...prices), span = max - min || 1;
  const xy = prices.map((p, i) => `${((i / (prices.length - 1)) * width).toFixed(1)},${(height - 2 - ((p - min) / span) * (height - 4)).toFixed(1)}`);
  const up = prices[prices.length - 1] >= prices[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className={up ? 'text-red-500' : 'text-emerald-500'}>
      <polyline points={xy.join(' ')} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

/** Full chart: monthly price with the launch MSRP as a reference line. */
export function PriceHistoryChart({ part, height = 160, dark = false }: { part: BuildComponent; height?: number; dark?: boolean }) {
  const points = part.priceHistory ?? [];
  if (points.length < 2) return <p className="text-xs text-muted-foreground">No price history yet.</p>;
  const prices = points.map(p => p.price);
  const low = Math.min(...prices), high = Math.max(...prices);
  const axis = dark ? 'rgba(255,255,255,0.6)' : 'var(--muted-foreground)';
  const id = `ph-${part._id}`;
  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-x-3 text-[11px] tabular-nums" style={{ color: axis }}>
        <span>Now <b className={dark ? 'text-white' : 'text-foreground'}>{usd(part.price)}</b></span>
        {part.msrp && <span>MSRP {usd(part.msrp)} (dashed)</span>}
        <span>Low {usd(low)}</span>
        <span>High {usd(high)}</span>
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#34d399" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={dark ? 'rgba(255,255,255,0.08)' : 'var(--border)'} vertical={false} />
          <XAxis dataKey="date" tickFormatter={monthName} tick={{ fontSize: 10, fill: axis }} minTickGap={24} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={usd} tick={{ fontSize: 10, fill: axis }} width={52} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
          <Tooltip formatter={(v: number) => [usd(v), 'Price']} labelFormatter={monthName}
            contentStyle={{ background: '#0b1220', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12, color: '#fff' }} />
          {part.msrp && <ReferenceLine y={part.msrp} stroke="#94a3b8" strokeDasharray="4 4" />}
          <Area type="monotone" dataKey="price" stroke="#34d399" strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
