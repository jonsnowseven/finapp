'use client';
import { useMemo, useState } from 'react';

type Point = { as_of: string; total: number };
const RANGES = [{ id: '3M', days: 92 }, { id: '1Y', days: 366 }, { id: 'All', days: Infinity }] as const;
const W = 1000, H = 300;
const day = (s: string) => new Date(`${s}T00:00:00`).getTime();
const label = (s: string, long = false) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('en-GB', long ? { day: 'numeric', month: 'short', year: 'numeric' } : { month: 'short', year: '2-digit' });
const eur = (n: number) => `€${Math.round(n).toLocaleString('pt-PT')}`;

export default function Trend({ data }: { data: Point[] }) {
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('1Y');
  const [at, setAt] = useState<number | null>(null);

  const g = useMemo(() => {
    const span = RANGES.find((r) => r.id === range)!.days * 86_400_000;
    const end = data.length ? day(data[data.length - 1].as_of) : 0;
    const pts = data.filter((p) => end - day(p.as_of) <= span);
    if (pts.length < 2) return null;
    const t0 = day(pts[0].as_of), t1 = day(pts[pts.length - 1].as_of);
    const lo0 = Math.min(...pts.map((p) => p.total)), hi0 = Math.max(...pts.map((p) => p.total));
    const pad = (hi0 - lo0) * 0.12 || hi0 * 0.02 || 1;
    const lo = Math.max(0, lo0 - pad * 1.6), hi = hi0 + pad;
    const xy = pts.map((p) => ({ x: ((day(p.as_of) - t0) / (t1 - t0 || 1)) * W, y: H - ((p.total - lo) / (hi - lo)) * H }));
    const line = xy.map((p, i) => (i ? `H${p.x.toFixed(1)}V${p.y.toFixed(1)}` : `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`)).join('');
    return { pts, xy, line };
  }, [data, range]);

  if (!g) {
    return (
      <section className="tt-trend">
        <h2>Trend</h2>
        <p className="tt-note">Your trend starts tomorrow. finapp saves one point each day.</p>
      </section>
    );
  }
  const { pts, xy, line } = g;
  const i = at ?? pts.length - 1;
  const diff = pts[i].total - pts[0].total;
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xy.forEach((p, k) => { if (Math.abs(p.x - x) < Math.abs(xy[best].x - x)) best = k; });
    setAt(best);
  };

  return (
    <section className="tt-trend">
      <div className="tt-trend-head">
        <p aria-live="off">
          <b>{at == null ? `${diff >= 0 ? '+' : '−'}${eur(Math.abs(diff))}` : eur(pts[i].total)}</b>{' '}
          <span>{at == null ? `since ${label(pts[0].as_of, true)}, new money included` : label(pts[i].as_of, true)}</span>
        </p>
        <div className="tt-ranges" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => { setRange(r.id); setAt(null); }}>{r.id}</button>
          ))}
        </div>
      </div>
      <div className="tt-plot" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
          aria-label={`Net worth from ${eur(pts[0].total)} on ${label(pts[0].as_of, true)} to ${eur(pts[pts.length - 1].total)} on ${label(pts[pts.length - 1].as_of, true)}`}>
          <path className="tt-area" d={`${line}V${H}H0Z`} />
          <path className="tt-line" d={line} vectorEffect="non-scaling-stroke" />
          {at != null && <path className="tt-cross" d={`M${xy[i].x} 0V${H}`} vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      <div className="tt-axis">
        <span>{label(pts[0].as_of)}, {eur(pts[0].total)}</span>
        <span>{label(pts[pts.length - 1].as_of)}, {eur(pts[pts.length - 1].total)}</span>
      </div>
    </section>
  );
}
