// Monthly payment for a loan of `balance` over `months`.
export function annuity(balance: number, annualPct: number, months: number): number {
  if (!(balance > 0 && months > 0)) return 0;
  const r = annualPct / 1200;
  return r > 0 ? (balance * r) / (1 - Math.pow(1 + r, -months)) : balance / months;
}

// Months to clear a loan at a fixed payment; null if the payment never clears it.
export function payoffMonths(balance: number, annualPct: number, payment: number): number | null {
  if (!(balance > 0 && payment > 0)) return null;
  const r = annualPct / 1200;
  if (r <= 0) return Math.ceil(balance / payment);
  if (payment <= balance * r) return null;
  return Math.ceil(-Math.log(1 - (balance * r) / payment) / Math.log(1 + r) - 1e-9);
}

// Annual rate (%) at which `balance` over `months` costs `payment` a month;
// null if no rate from 0 to 20% fits.
export function impliedRate(balance: number, payment: number, months: number): number | null {
  if (!(balance > 0 && payment > 0 && months > 0)) return null;
  let lo = 0, hi = 20;
  if (payment < annuity(balance, lo, months) || payment > annuity(balance, hi, months)) return null;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (annuity(balance, mid, months) < payment) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
