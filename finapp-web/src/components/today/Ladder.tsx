'use client';
import { rungsAbove, spaceRungs, stackBlocks, scaleTicks, type Block } from '../../lib/ladder';

const HEIGHT = 560;      // px from zero to the top rung
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}k` : String(n));

export default function Ladder({ holdings, total, monthly }: { holdings: Block[]; total: number; monthly: number }) {
  if (total <= 0) return null;
  const all = rungsAbove(total, monthly);
  const px = HEIGHT / all[all.length - 1].value;
  const rungs = spaceRungs(all, px, 24);
  const blocks = stackBlocks(holdings, px, 18).reverse();
  const next = rungs[0];
  const when = (m: number | null) => {
    if (m == null) return '';
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m);
    return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  };

  return (
    <section className="tt-ladder" aria-label="Net worth ladder">
      <p className="tt-next">
        €{Math.ceil(next.value - total).toLocaleString('pt-PT')} to the next rung
        {next.months != null && `, about ${next.months} month${next.months === 1 ? '' : 's'}`}
      </p>
      <div className="tt-tower" style={{ height: HEIGHT + 22 }}>
        {rungs.map((r, i) => (
          <div key={r.value} className={`tt-rung ${i === 0 ? 'is-next' : ''}`} style={{ bottom: r.value * px }}>
            <b>€{short(r.value)}</b><span>{when(r.months)}</span>
          </div>
        ))}
        {scaleTicks(total).map((t) => (
          <div key={t} className="tt-tick" style={{ bottom: t * px }}>{short(t)}</div>
        ))}
        <div className="tt-stack" style={{ height: total * px }}>
          {blocks.map((b, i) => (
            <div key={b.name} className={`tt-block ${i === blocks.length - 1 ? 'is-base' : ''}`} style={{ flexGrow: b.value }}>
              <span>{b.name}</span><b>€{Math.round(b.value).toLocaleString('pt-PT')}</b>
            </div>
          ))}
        </div>
      </div>
      {monthly > 0 && <p className="tt-note">Dates assume €{monthly.toLocaleString('pt-PT')} a month and no growth.</p>}
    </section>
  );
}
