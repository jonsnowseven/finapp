'use client';

export interface Holding {
  entity: string; value: number; invested: number; count: number;
  valued: boolean; valuationDate?: string; info?: string;
  history: { as_of: string; value: number }[];
}
const eur = (n: number, d = 0) => `€${n.toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d })}`;

function Spark({ data }: { data: { value: number }[] }) {
  const v = data.map((d) => d.value), lo = Math.min(...v), hi = Math.max(...v);
  const d = v.map((x, i) => {
    const px = ((i / (v.length - 1)) * 300).toFixed(1), py = (38 - ((x - lo) / (hi - lo || 1)) * 34).toFixed(1);
    return i ? `H${px}V${py}` : `M${px} ${py}`;
  }).join('');
  return <svg className="tt-spark" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path className="tt-line" d={d} vectorEffect="non-scaling-stroke" /></svg>;
}

export default function Holdings({ items, total, hidden }: { items: Holding[]; total: number; hidden: boolean }) {
  return (
    <section className="tt-holdings">
      <div className="tt-row-head"><h2>Holdings</h2><span>Value</span><span>Share</span></div>
      {items.map((h) => {
        const share = total > 0 ? (h.value / total) * 100 : 0;
        const first = h.history[0];
        const change = first ? h.value - first.value : 0;
        return (
          <details key={h.entity}>
            <summary>
              <span>{h.entity}</span>
              <b>{hidden ? '••••••' : eur(h.value)}</b>
              <span>{hidden ? '••' : `${share.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`}</span>
              {!hidden && <i style={{ width: `${Math.max(0, Math.min(100, share))}%` }} />}
            </summary>
            <div className="tt-more">
              {!hidden && h.history.length >= 2 && (
                <><Spark data={h.history} /><p>{change >= 0 ? '+' : '−'}{eur(Math.abs(change), 2)} since {first.as_of}</p></>
              )}
              <p>{hidden ? 'Balances are hidden.' : `${eur(h.value, 2)} now, ${eur(h.invested, 2)} invested.`}</p>
              <p>{h.valued ? `Valued: ${h.valuationDate ?? 'statement'}` : `${h.count} operation${h.count === 1 ? '' : 's'}, no valuation yet`}</p>
              {h.info && !hidden && <pre>{h.info}</pre>}
            </div>
          </details>
        );
      })}
    </section>
  );
}
