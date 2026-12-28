// Identity helpers for Banco Invest subscription lots.
//
// The "Posição Actual" statement lists every lot, newest first, so a lot's row
// position changes each month. Keys must therefore come from the lot itself
// (date + units + price), never from its row index — otherwise each re-import
// inserts the whole history again.

export interface LotRow {
  date: string;
  quantity: number | string | null;
  price: number | string | null;
  source_document: string | null;
}

const lotId = (date: string, qty: number, price: number) =>
  `${date}_${qty.toFixed(4)}_${price.toFixed(4)}`;

// Returns a key builder for one statement. Genuinely identical lots within the
// same statement get a numeric suffix so both are kept.
export function lotKeyBuilder(account: string) {
  const seen: Record<string, number> = {};
  return (date: string, qty: number, price: number): string => {
    const id = lotId(date, qty, price);
    const n = seen[id] ?? 0;
    seen[id] = n + 1;
    return `bancoinvest_${account}_${id}${n ? `_${n}` : ''}`;
  };
}

// Existing rows that repeat a lot in the statement just imported, but under an
// older key. Limited to the same account (or rows saved before the account was
// readable); lots absent from the statement are never returned.
export function staleDuplicates<T extends LotRow>(existing: T[], imported: LotRow[], account: string): T[] {
  const idOf = (r: LotRow) => lotId(r.date, Number(r.quantity), Number(r.price));
  const keys = new Set(imported.map((r) => r.source_document));
  const lots = new Set(imported.map(idOf));
  return existing.filter((r) => {
    const key = r.source_document ?? '';
    const sameAccount = key.startsWith(`bancoinvest_${account}_`) || key.startsWith('bancoinvest_unknown_');
    return sameAccount && !keys.has(key) && lots.has(idOf(r));
  });
}
