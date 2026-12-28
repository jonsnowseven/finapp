// Net worth ladder: holdings stacked to scale, with milestone rungs above.

export interface Rung { value: number; months: number | null }
export interface Block { name: string; value: number }

const nice = (x: number) => {
  if (!(x > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
};

// Distance between milestones at a given net worth.
const rungStep = (t: number) => (t < 20_000 ? 2_000 : t < 200_000 ? 10_000 : t < 500_000 ? 25_000 : t < 1_000_000 ? 50_000 : 100_000);

// Months of contributions needed to reach `value`, ignoring growth.
export const monthsTo = (value: number, total: number, monthly: number) =>
  monthly > 0 ? Math.ceil((value - total) / monthly) : null;

// Up to `count` milestones above `total`. The first may be a half step, so there
// is always something close to aim for.
export function rungsAbove(total: number, monthly: number, count = 4): Rung[] {
  const step = rungStep(total);
  const half = step / 2;
  const first = (Math.floor(total / half) + 1) * half;
  const values = [first];
  let v = (Math.floor(first / step) + 1) * step;
  while (values.length < count) { values.push(v); v += step; }
  return values.map((value) => ({ value, months: monthsTo(value, total, monthly) }));
}

// Drop rungs whose labels would collide once drawn, always keeping the next one.
export function spaceRungs(rungs: Rung[], pxPerEuro: number, minGap: number): Rung[] {
  const out: Rung[] = [];
  for (const r of rungs) {
    const last = out[out.length - 1];
    if (!last || (r.value - last.value) * pxPerEuro >= minGap) out.push(r);
  }
  return out;
}

// Holdings from largest to smallest; those too thin to label share one block.
export function stackBlocks(holdings: Block[], pxPerEuro: number, minPx: number): Block[] {
  const sorted = holdings.filter((h) => h.value > 0).sort((a, b) => b.value - a.value);
  const big = sorted.filter((h) => h.value * pxPerEuro >= minPx);
  const small = sorted.filter((h) => h.value * pxPerEuro < minPx);
  if (!small.length) return big;
  const name = small.length <= 2 ? small.map((h) => h.name).join(', ') : `${small.length} others`;
  return [...big, { name, value: small.reduce((a, h) => a + h.value, 0) }];
}

// Round scale marks from 0 up to the current total.
export function scaleTicks(total: number): number[] {
  const step = nice(total / 3);
  const out: number[] = [];
  for (let v = 0; v < total * 0.92; v += step) out.push(v);
  return out;
}
