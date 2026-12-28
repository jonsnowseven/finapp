'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import { entityHex, typeSign, cryptoSymbol, TR_EUR_SYMBOL, defaultReturn, defaultTer, defaultTax, DEFAULT_MONTHLY_BUY, LIQUID_ENTITIES } from '../lib/entities';
import { xirr, type CashFlow } from '../lib/finance';
import { summarizeExpenses, type ExpenseRow } from '../lib/expenses';
import { useHideBalance } from '../lib/useHideBalance';
import { annuity, payoffMonths } from '../lib/loan';
import Ladder from '../components/today/Ladder';
import Trend from '../components/today/Trend';
import DoNext from '../components/today/DoNext';
import Holdings, { type Holding } from '../components/today/Holdings';
import { reportError } from '../lib/devError';

interface PlanInputs {
  profile?: { birthDate?: string; netSalary?: number; salaryPeriod?: 'month' | 'year' };
  fire?: { amount: number; period: 'month' | 'year'; swr: number; inflation?: number; retYears?: number };
  // annualPct is the Euribor part only; the rate you pay is annualPct + spread.
  mortgage?: { balance: number; annualPct: number; payment: number; spread?: number; remainingMonths?: number };
  rows?: Record<string, { monthly?: number }>;
}
const LOAN_EXTRA = 300;   // example extra repayment (€/month) in the mortgage panel

interface EntityBalance {
  entity: string;
  balance: number;
  count: number;
  valuation?: number;     // current market value (if a statement valuation exists)
  valuationDate?: string;
  info?: string;          // how the valuation was calculated (tooltip)
}

export default function HomePage() {
  const [metrics, setMetrics] = useState({ totalValue: 0, transactionCount: 0, totalFees: 0 });
  const [entityBalances, setEntityBalances] = useState<EntityBalance[]>([]);
  const [xirrRate, setXirrRate] = useState<number | null>(null);
  const [snapshots, setSnapshots] = useState<{ as_of: string; total: number }[]>([]);
  const [entityHistory, setEntityHistory] = useState<Record<string, { as_of: string; value: number }[]>>({});
  const [expenseRows, setExpenseRows] = useState<ExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isDev = process.env.NODE_ENV !== 'production';

  const fmt = (n: number) =>
    `€${n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Shared hide-balance state (synced with the Navbar toggle and other tabs).
  const { hidden: hideBalance, toggle: toggleHide, money } = useHideBalance();

  // Plan inputs edited on the Forecast and Mortgage pages: cached on this device,
  // then replaced by the synced copy.
  const [plan, setPlan] = useState<PlanInputs>({});
  useEffect(() => {
    const read = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? undefined; } catch { return undefined; } };
    setPlan({ profile: read('finapp_profile'), fire: read('finapp_fire'), mortgage: read('finapp_mortgage'), rows: read('finapp_forecast_rows') });
    Promise.resolve(supabase.from('forecast_settings').select('profile, fire, mortgage, rows').limit(1).maybeSingle())
      .then(({ data, error }) => {
        if (error) reportError('forecast_settings (today) load', error);
        if (data) setPlan((p) => ({ profile: data.profile ?? p.profile, fire: data.fire ?? p.fire, mortgage: data.mortgage ?? p.mortgage, rows: data.rows ?? p.rows }));
      })
      .catch((err) => reportError('forecast_settings (today) load', err));
  }, []);

  const total = metrics.totalValue;
  const swr = plan.fire?.swr || 4;
  const monthlyWithdrawal = (total * swr) / 100 / 12;
  const fireAnnual = plan.fire?.amount ? (plan.fire.period === 'year' ? plan.fire.amount : plan.fire.amount * 12) : 0;
  const fireTarget = fireAnnual / (swr / 100);

  // Recurring contributions: the Forecast page's saved amounts win over the defaults.
  const monthlyBuys = entityBalances
    .map((b) => ({ name: b.entity, amount: plan.rows?.[b.entity]?.monthly ?? DEFAULT_MONTHLY_BUY[b.entity] ?? 0 }))
    .filter((b) => b.amount > 0)
    .sort((x, y) => y.amount - x.amount);
  const monthlyTotal = monthlyBuys.reduce((sum, b) => sum + b.amount, 0);

  const liquidSavings = entityBalances
    .filter((b) => LIQUID_ENTITIES.has(b.entity))
    .reduce((sum, b) => sum + (b.valuation ?? b.balance), 0);
  const cashflow = useMemo(() => summarizeExpenses(expenseRows, { liquidSavings }), [expenseRows, liquidSavings]);
  const statementMonths = useMemo(() => new Set(expenseRows.map((e) => e.date.slice(0, 7))), [expenseRows]);

  const holdings: Holding[] = entityBalances.map((b) => ({
    entity: b.entity, value: b.valuation ?? b.balance, invested: b.balance, count: b.count,
    valued: b.valuation !== undefined, valuationDate: b.valuationDate, info: b.info, history: entityHistory[b.entity] ?? [],
  }));

  const loan = plan.mortgage;
  const loanRate = loan ? loan.annualPct + (loan.spread ?? 0) : 0;
  // Same baseline as the Mortgage page: the payment that ends the loan on schedule.
  const loanMonths = !loan ? null : loan.remainingMonths || payoffMonths(loan.balance, loanRate, loan.payment);
  const loanFaster = loan && loanMonths
    ? payoffMonths(loan.balance, loanRate, annuity(loan.balance, loanRate, loanMonths) + LOAN_EXTRA) : null;

  const [report, setReport] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // PII-free Markdown summary (institutions + product themes only; no names,
  // accounts, IBANs or emails) to paste into an AI assistant. Uses the same synced
  // plan inputs as the page above, never this device's cache, which can be stale.
  function buildReport(): string {
    const { profile = {}, fire: fireP, mortgage: mort } = plan;

    const monthlyNet = profile.salaryPeriod === 'year' ? (profile.netSalary || 0) / 12 : (profile.netSalary || 0);
    const monthlyInvested = monthlyTotal;
    const rate = monthlyNet > 0 ? (monthlyInvested / monthlyNet) * 100 : null;
    const age = profile.birthDate ? Math.floor((Date.now() - new Date(profile.birthDate).getTime()) / (365.25 * 864e5)) : null;
    const totalInvested = entityBalances.reduce((a, b) => a + b.balance, 0);

    const L: string[] = [];
    L.push('# Investment Portfolio Summary');
    L.push(`_Generated ${new Date().toISOString().slice(0, 10)} · figures in EUR · no personal identifiers._`);
    L.push('', '## Profile');
    if (age != null && !isNaN(age)) L.push(`- Age: ~${age}`);
    if (monthlyNet > 0) L.push(`- Net salary: ${fmt(monthlyNet)}/month`);
    L.push(`- Monthly invested (recurring): ${fmt(monthlyInvested)}${rate != null ? ` (${rate.toFixed(1)}% of net salary)` : ''}`);
    L.push('', '## Holdings (current value)');
    L.push('| Institution | Current value | Invested | Assumed return% | TER% | Tax% |');
    L.push('|---|--:|--:|--:|--:|--:|');
    for (const b of entityBalances) {
      const value = b.valuation ?? b.balance;
      L.push(`| ${b.entity} | ${fmt(value)} | ${fmt(b.balance)} | ${defaultReturn(b.entity)} | ${defaultTer(b.entity)} | ${defaultTax(b.entity)} |`);
    }
    L.push('');
    L.push(`- Total portfolio value: ${fmt(metrics.totalValue)}`);
    L.push(`- Total invested (cost basis): ${fmt(totalInvested)}`);
    L.push(`- Total fees paid: ${fmt(metrics.totalFees)}`);
    if (fireP && fireP.amount > 0) {
      const annual = fireP.period === 'year' ? fireP.amount : fireP.amount * 12;
      const swr = (fireP.swr || 4) / 100;
      L.push('', '## FIRE');
      L.push(`- Annual expenses: ${fmt(annual)}`);
      if (swr > 0) L.push(`- FIRE number (${(1 / swr).toFixed(0)}×): ${fmt(annual / swr)}`);
      L.push(`- Withdrawal rate: ${fireP.swr ?? 4}% · Inflation: ${fireP.inflation ?? 2}% · Retire in: ${fireP.retYears ?? 30}y`);
    }
    if (mort && mort.balance > 0) {
      L.push('', '## Mortgage (Crédito Habitação)');
      L.push(`- Outstanding: ${fmt(mort.balance)} · Rate: ${(mort.annualPct + (mort.spread ?? 0)).toFixed(2)}% (Euribor ${mort.annualPct}% + spread ${mort.spread ?? 0}%) · Payment: ${fmt(mort.payment)}/month${mort.remainingMonths ? ` · Remaining: ${mort.remainingMonths} months` : ''}`);
    }
    const ex = cashflow;
    if (ex) {
      L.push('', `## Cashflow (avg over last ${ex.months} full month${ex.months > 1 ? 's' : ''}, from imported statements)`);
      L.push(`- Avg monthly expenses: ${fmt(ex.avgMonthlyExpenses)}`);
      L.push(`- Avg monthly income: ${fmt(ex.avgMonthlyIncome)}`);
      if (ex.savingsRate != null) L.push(`- Savings rate: ${(ex.savingsRate * 100).toFixed(1)}%`);
      if (ex.fixedPct != null) L.push(`- Fixed vs discretionary: ${(ex.fixedPct * 100).toFixed(0)}% fixed / ${((ex.discretionaryPct ?? 0) * 100).toFixed(0)}% discretionary`);
      if (ex.runwayMonths != null) L.push(`- Emergency runway (liquid savings ÷ monthly expenses): ${ex.runwayMonths.toFixed(1)} months`);
      if (ex.trendPct != null) L.push(`- Expense trend (recent 3mo vs prior 3mo): ${ex.trendPct >= 0 ? '+' : ''}${(ex.trendPct * 100).toFixed(1)}%`);
      const top = ex.categories.slice(0, 6);
      if (top.length) {
        L.push('- Top spend categories (share of spend):');
        for (const c of top) L.push(`  - ${c.label}: ${(c.pct * 100).toFixed(0)}% (${fmt(c.avg)}/mo)`);
      }
      if (ex.incomeCategories.length) {
        L.push('- Income by source (avg/mo):');
        for (const c of ex.incomeCategories) L.push(`  - ${c.label}: ${fmt(c.avg)}/mo`);
      }
      if (ex.movements.length) {
        L.push('- Movements excluded from spend/income (avg/mo, + in / − out):');
        for (const m of ex.movements) L.push(`  - ${m.label}: ${m.avgMonthly >= 0 ? '+' : '−'}${fmt(Math.abs(m.avgMonthly))}/mo`);
      }
    }

    L.push('', '## Goals', '- Buy / pay off a home; reach financial independence (FIRE).');
    L.push('', '## Request');
    L.push('Analyse this portfolio against my income and goals. Give specific, prioritised ' +
      'recommendations on allocation & diversification, fees (TER) and taxes, the ' +
      'mortgage-vs-invest trade-off, savings rate, and progress toward the FIRE number. ' +
      'You may project growth using the assumed returns. Flag risks and quick wins. ' +
      'This is general information, not regulated advice.');
    return L.join('\n');
  }

  function copyReport() {
    if (!report) return;
    navigator.clipboard?.writeText(report).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }
  function downloadReport() {
    if (!report) return;
    const blob = new Blob([report], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'portfolio-report.md'; a.click();
    URL.revokeObjectURL(url);
  }

  async function fetchDashboardData(fresh = false) {
    const q = fresh ? '?fresh=1' : '';
    const { data, error } = await supabase.from('transactions').select('*');
    if (error) reportError('dashboard: transactions load', error);
    if (!error && data) {
      const fees = data.reduce((acc, curr) => acc + Number(curr.fees || 0), 0);

      // Net contributed/invested balance per entity:
      // buy/deposit/interest/dividend add, sell subtracts.
      const byEntity: Record<string, EntityBalance> = {};
      for (const tx of data) {
        const e = tx.entity;
        if (!byEntity[e]) byEntity[e] = { entity: e, balance: 0, count: 0 };
        byEntity[e].balance += typeSign(tx.transaction_type) * Number(tx.amount);
        byEntity[e].count += 1;
      }

      // Overlay latest statement valuations (e.g. Aforro w/ accrued interest).
      // Gracefully ignored if the valuations table doesn't exist yet.
      const { data: vals } = await supabase
        .from('valuations')
        .select('*')
        .order('as_of_date', { ascending: true });
      if (vals) {
        for (const v of vals) {
          if (!byEntity[v.entity]) byEntity[v.entity] = { entity: v.entity, balance: 0, count: 0 };
          // ascending order → last write wins = most recent valuation
          byEntity[v.entity].valuation = Number(v.value);
          byEntity[v.entity].valuationDate = v.as_of_date;
        }
      }

      // Live(ish) valuation for Aforro: accrue the last statement TOTAL forward to
      // today at the current Euribor-3M-derived rate. The unit value is path-dependent
      // cumulative interest, so this is an estimate between statements (statement = truth).
      const aforro = byEntity['Aforro'];
      if (aforro?.valuation && aforro.valuationDate) {
        const stmtValue = aforro.valuation;
        const stmtDate = aforro.valuationDate;
        try {
          const res = await fetch(`/api/euribor${q}`);
          const j = await res.json();
          const eur = Number(j.rate); // percent
          if (isFinite(eur)) {
            // Série F: Euribor 3M + 1.00% spread, capped at 2.50% gross.
            // (Permanence premium omitted — slight underestimate.)
            const uncapped = eur + 1.0;
            const annualPct = Math.min(uncapped, 2.5);
            const annual = annualPct / 100;
            const start = new Date(stmtDate).getTime();
            const days = Math.max(0, (Date.now() - start) / 86_400_000);
            aforro.valuation = stmtValue * (1 + annual * days / 365);
            aforro.valuationDate = `est. · Euribor3M ${eur.toFixed(3)}%`;
            aforro.info =
              `ESTIMATE — Certificados de Aforro Série F.\n\n` +
              `Base: last statement TOTAL of ${fmt(stmtValue)} on ${stmtDate}, ` +
              `grown to today over ~${Math.round(days)} days.\n\n` +
              `Rate: Euribor 3M (${eur.toFixed(3)}%) + 1.00% spread = ${uncapped.toFixed(3)}%, ` +
              `capped at 2.50% gross → applied ${annualPct.toFixed(3)}%` +
              `${uncapped > 2.5 ? ' (CAP active)' : ''}.\n\n` +
              `Permanence premium: Série F adds a premium that grows the longer you hold ` +
              `(from the 2nd year onward). It is NOT included here, so the figure is slightly ` +
              `conservative.\n\n` +
              `Method: real interest resets monthly and capitalises quarterly; this uses simple ` +
              `daily accrual at the current rate as an approximation. Re-import a newer statement ` +
              `for an exact base.`;
          }
        } catch {
          // Euribor unavailable — keep the raw statement valuation
        }
      }

      // Live(ish) valuation for Revolut Boosted: accrue the statement balance
      // forward at 2.50%/yr (TANB), interest credited daily.
      const rev = byEntity['Revolut'];
      if (rev?.valuation && rev.valuationDate) {
        const base = rev.valuation;
        const baseDate = rev.valuationDate;
        // 2.50% gross TANB, less 28% PT withholding tax → 1.80% net.
        const annual = 0.025 * (1 - 0.28);
        const start = new Date(baseDate).getTime();
        const days = Math.max(0, (Date.now() - start) / 86_400_000);
        rev.valuation = base * (1 + annual * days / 365);
        rev.valuationDate = 'est. · 1.8% net/yr';
        rev.info =
          `ESTIMATE — Revolut Boosted (Poupança de Acesso Imediato).\n\n` +
          `Base: statement balance ${fmt(base)} on ${baseDate}, accrued ~${Math.round(days)} ` +
          `days at 1.80%/yr NET (2.50% gross TANB − 28% PT withholding tax), daily crediting.\n\n` +
          `Re-import a newer statement for an exact base.`;
      }

      // Live valuation for Kraken: net crypto holdings × current EUR price.
      const krakenHoldings: Record<string, number> = {};
      for (const tx of data) {
        if (tx.entity !== 'Kraken' || !tx.quantity) continue;
        krakenHoldings[tx.asset_name] =
          (krakenHoldings[tx.asset_name] ?? 0) + typeSign(tx.transaction_type) * Number(tx.quantity);
      }
      const heldAssets = Object.entries(krakenHoldings).filter(([, units]) => units > 1e-9);
      if (heldAssets.length) {
        try {
          const symbolMap = heldAssets.map(([asset]) => ({ asset, symbol: cryptoSymbol(asset) }));
          const res = await fetch(`/api/marketdata?symbols=${symbolMap.map(s => s.symbol).join(',')}${fresh ? '&fresh=1' : ''}`);
          const json = await res.json();
          const priceBySymbol: Record<string, number> = {};
          for (const q of json.quotes ?? []) priceBySymbol[q.symbol] = Number(q.price);

          let krakenValue = 0;
          for (const { asset, symbol } of symbolMap) {
            const price = priceBySymbol[symbol];
            if (price) krakenValue += krakenHoldings[asset] * price;
          }
          if (krakenValue > 0) {
            if (!byEntity['Kraken']) byEntity['Kraken'] = { entity: 'Kraken', balance: 0, count: 0 };
            byEntity['Kraken'].valuation = krakenValue;
            byEntity['Kraken'].valuationDate = 'live';
            const holdingsStr = symbolMap
              .filter(({ asset }) => krakenHoldings[asset] > 1e-9)
              .map(({ asset, symbol }) => `${asset}: ${krakenHoldings[asset].toFixed(6)} × ${priceBySymbol[symbol] ? fmt(priceBySymbol[symbol]) : 'n/a'}`)
              .join('\n');
            byEntity['Kraken'].info =
              `LIVE — crypto holdings valued at current market price.\n\n` +
              `Holdings = buys − sells per coin, from imported Kraken trades only ` +
              `(transfers/staking outside the trade history are not counted).\n\n` +
              `Prices: Yahoo Finance EUR pairs (e.g. BTC-EUR). Coins without an EUR quote are skipped.\n\n` +
              `${holdingsStr}\n\n` +
              `Updates on each Refresh.`;
          }
        } catch {
          // market data unavailable — fall back to net invested
        }
      }

      // Live valuation for Trade Republic: net ETF holdings × current EUR price.
      const trHoldings: Record<string, number> = {};
      for (const tx of data) {
        if (tx.entity !== 'Trade Republic' || !tx.quantity) continue;
        trHoldings[tx.asset_name] =
          (trHoldings[tx.asset_name] ?? 0) + typeSign(tx.transaction_type) * Number(tx.quantity);
      }
      const trHeld = Object.entries(trHoldings).filter(([, u]) => u > 1e-9);
      if (trHeld.length) {
        try {
          // Only assets with a known Yahoo ticker can be priced
          const mapped = trHeld
            .map(([asset]) => ({ asset, symbol: TR_EUR_SYMBOL[asset] }))
            .filter((m): m is { asset: string; symbol: string } => !!m.symbol);
          const unmapped = trHeld.filter(([asset]) => !TR_EUR_SYMBOL[asset]).map(([a]) => a);

          let trValue = 0;
          const lines: string[] = [];
          if (mapped.length) {
            const res = await fetch(`/api/marketdata?symbols=${mapped.map(s => s.symbol).join(',')}${fresh ? '&fresh=1' : ''}`);
            const json = await res.json();
            const bySymbol: Record<string, { price: number; currency: string }> = {};
            for (const q of json.quotes ?? []) bySymbol[q.symbol] = { price: Number(q.price), currency: q.currency };

            for (const { asset, symbol } of mapped) {
              const q = bySymbol[symbol];
              if (q && q.currency === 'EUR') {
                trValue += trHoldings[asset] * q.price;
                lines.push(`${asset}: ${trHoldings[asset].toFixed(4)} × ${fmt(q.price)} (${symbol})`);
              } else {
                lines.push(`${asset}: skipped (${q ? `${q.currency} quote` : 'no quote'}, ${symbol})`);
              }
            }
          }
          for (const a of unmapped) lines.push(`${a}: skipped (no ticker mapping)`);

          if (trValue > 0) {
            if (!byEntity['Trade Republic']) byEntity['Trade Republic'] = { entity: 'Trade Republic', balance: 0, count: 0 };
            byEntity['Trade Republic'].valuation = trValue;
            byEntity['Trade Republic'].valuationDate = 'live';
            byEntity['Trade Republic'].info =
              `LIVE — ETF holdings valued at current market price.\n\n` +
              `Holdings = buys − sells per fund, from imported Trade Republic transactions.\n\n` +
              `Prices: Yahoo Finance EUR-quoted listings (Xetra/Euronext) of each ISIN. ` +
              `Only EUR quotes are counted; non-EUR or unmapped funds are skipped.\n\n` +
              `${lines.join('\n')}\n\n` +
              `Tickers are a best-effort map — verify them in src/lib/entities.ts. ` +
              `Updates on each Refresh.`;
          }
        } catch {
          // market data unavailable — fall back to net invested
        }
      }

      // Trade Republic cash-at-interest (statement ending balance) — tracked as its
      // own line like Revolut Boosted, and accrued forward at the live Euribor rate
      // (net of 28% PT withholding) so the Overview stays up to date between statements.
      const trCashEntity = byEntity['Trade Republic Cash'];
      if (trCashEntity?.valuation && trCashEntity.valuationDate) {
        const base = trCashEntity.valuation;
        const baseDate = trCashEntity.valuationDate;
        const days = Math.max(0, (Date.now() - new Date(baseDate).getTime()) / 86_400_000);

        // Ledger movements dated AFTER the statement snapshot (e.g. a manual
        // withdrawal to fund a trade) aren't in `base` yet — apply them on top so
        // the estimate doesn't silently ignore activity until the next import.
        const postBaseDelta = data
          .filter((tx) => tx.entity === 'Trade Republic Cash' && tx.date > baseDate)
          .reduce((sum, tx) => sum + typeSign(tx.transaction_type) * Number(tx.amount), 0);

        let eur = NaN;
        try { const r = await fetch(`/api/euribor${q}`); eur = Number((await r.json()).rate); } catch { /* keep raw */ }
        if (isFinite(eur)) {
          const net = eur * (1 - 0.28);           // 28% PT withholding on interest
          trCashEntity.valuation = base * (1 + (net / 100) * days / 365) + postBaseDelta;
          trCashEntity.valuationDate = `est. · Euribor3M ${eur.toFixed(3)}% net`;
          trCashEntity.info =
            `Trade Republic cash at interest — checking-account balance (escrow + money-market fund).\n\n` +
            `Base: statement balance ${fmt(base)} on ${baseDate}, accrued ~${Math.round(days)} days at ` +
            `${net.toFixed(2)}%/yr NET (Euribor 3M ${eur.toFixed(3)}% − 28% PT tax)` +
            (postBaseDelta ? `, plus ${fmt(postBaseDelta)} in ledger activity recorded since the statement.` : '.') +
            `\n\nImport a newer statement PDF to reset the base.`;
        } else {
          trCashEntity.valuation = base + postBaseDelta;
          trCashEntity.info =
            `Trade Republic cash at interest — statement balance ${fmt(base)} on ${baseDate}` +
            (postBaseDelta ? `, plus ${fmt(postBaseDelta)} in ledger activity recorded since.` : '.') +
            ` Euribor unavailable, showing the raw balance. Import a newer statement PDF to update.`;
        }
      }

      // Live valuation for DeGiro: net holdings × current price, auto-resolved by ISIN.
      // ISIN is embedded in source_document: "degiro_web_<ISIN>_<date>_<time>_<idx>".
      const dgHoldings: Record<string, number> = {};   // isin -> units
      const dgName: Record<string, string> = {};        // isin -> product name
      for (const tx of data) {
        if (tx.entity !== 'DeGiro' || !tx.quantity) continue;
        const m = String(tx.source_document ?? '').match(/^degiro_web_([A-Z0-9]{12})_/);
        if (!m) continue;
        const isin = m[1];
        dgHoldings[isin] = (dgHoldings[isin] ?? 0) + typeSign(tx.transaction_type) * Number(tx.quantity);
        dgName[isin] = tx.asset_name;
      }
      const dgHeld = Object.entries(dgHoldings).filter(([, u]) => u > 1e-9);
      if (dgHeld.length) {
        try {
          const isins = dgHeld.map(([isin]) => isin);
          const res = await fetch(`/api/valuate?isins=${isins.join(',')}${fresh ? '&fresh=1' : ''}`);
          const json = await res.json();
          const byIsin: Record<string, any> = {};
          for (const r of json.results ?? []) byIsin[r.isin] = r;

          let dgValue = 0;
          const lines: string[] = [];
          for (const [isin, units] of dgHeld) {
            const r = byIsin[isin];
            const name = dgName[isin] ?? isin;
            if (r && r.priceEur > 0) {
              dgValue += units * r.priceEur;
              const conv = r.currency === 'EUR' ? '' : ` ${r.currency}→EUR`;
              lines.push(`${name}: ${units} × ${fmt(r.priceEur)} (${r.symbol}${conv})`);
            } else {
              lines.push(`${name}: unpriced (ISIN ${isin})`);
            }
          }

          if (dgValue > 0) {
            if (!byEntity['DeGiro']) byEntity['DeGiro'] = { entity: 'DeGiro', balance: 0, count: 0 };
            byEntity['DeGiro'].valuation = dgValue;
            byEntity['DeGiro'].valuationDate = 'live';
            byEntity['DeGiro'].info =
              `LIVE — holdings valued at current market price.\n\n` +
              `Holdings = buys − sells per position, from imported DeGiro transactions.\n\n` +
              `Each ISIN is auto-resolved to a Yahoo ticker; non-EUR prices are converted ` +
              `to EUR at the current FX rate. Positions that can't be resolved are unpriced.\n\n` +
              `${lines.join('\n')}\n\n` +
              `Updates on each Refresh.`;
          }
        } catch {
          // market data unavailable — fall back to net invested
        }
      }

      // LEGO investments (separate table): current value as valuation, paid as invested.
      const { data: lego, error: legoError } = await supabase.from('lego_sets').select('paid, value');
      if (legoError) reportError('dashboard: lego_sets load', legoError);
      if (lego && lego.length) {
        const paid = lego.reduce((a, r) => a + Number(r.paid ?? 0), 0);
        const value = lego.reduce((a, r) => a + Number(r.value ?? 0), 0);
        if (value > 0) {
          byEntity['Lego'] = {
            entity: 'Lego',
            balance: paid,
            count: lego.length,
            valuation: value,
            valuationDate: 'BrickEconomy',
            info:
              `LEGO sets at current market value (from the last import).\n\n` +
              `${lego.length} set${lego.length !== 1 ? 's' : ''} · paid ${fmt(paid)} · value ${fmt(value)}.\n\n` +
              `Managed in the Lego tab.`,
          };
        }
      }

      // Card display value = valuation when present, else net invested
      const displayVal = (b: EntityBalance) => b.valuation ?? b.balance;
      const balances = Object.values(byEntity).sort((a, b) => displayVal(b) - displayVal(a));
      const total = balances.reduce((acc, b) => acc + displayVal(b), 0);

      setMetrics({ totalValue: total, transactionCount: data.length, totalFees: fees });
      setEntityBalances(balances);

      // XIRR: contributions (buy/deposit) negative, withdrawals (sell) positive,
      // plus current total as a final inflow today. interest/dividend are internal.
      const cfs: CashFlow[] = [];
      for (const tx of data) {
        // TR cash pot is internal (funds ETF buys, which already count as
        // contributions) — skip so contributions aren't double-counted.
        if (tx.entity === 'Trade Republic Cash') continue;
        const t = (tx.transaction_type ?? '').toLowerCase();
        const amt = Number(tx.amount);
        if (t === 'buy' || t === 'deposit') cfs.push({ date: new Date(tx.date), amount: -amt });
        else if (t === 'sell') cfs.push({ date: new Date(tx.date), amount: amt });
      }
      if (total > 0) cfs.push({ date: new Date(), amount: total });
      setXirrRate(xirr(cfs));

      // Persist today's snapshot (daily upsert), then load the history.
      if (total > 0) {
        const by_entity = Object.fromEntries(balances.map((b) => [b.entity, Math.round(displayVal(b))]));
        try {
          await fetch('/api/snapshot', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ as_of: new Date().toISOString().slice(0, 10), total: Math.round(total), by_entity }),
          });
        } catch { /* ignore */ }
      }
      const { data: snaps, error: snapsError } = await supabase.from('snapshots').select('as_of, total, by_entity').order('as_of', { ascending: true });
      if (snapsError) reportError('dashboard: snapshots load', snapsError);
      if (snaps) {
        setSnapshots(snaps.map((s) => ({ as_of: s.as_of, total: Number(s.total) })));
        // Per-institution series for the card sparklines (daily by_entity breakdown).
        const hist: Record<string, { as_of: string; value: number }[]> = {};
        for (const s of snaps) {
          for (const [ent, v] of Object.entries((s.by_entity ?? {}) as Record<string, number>)) {
            (hist[ent] ??= []).push({ as_of: s.as_of, value: Number(v) });
          }
        }
        setEntityHistory(hist);
      }

      // Expenses ledger (for the AI report's cashflow section). Ignored if table absent.
      const { data: exp, error: expError } = await supabase.from('expenses').select('date, amount, tag, tag_label');
      if (expError) reportError('dashboard: expenses load', expError);
      if (exp) setExpenseRows(exp as ExpenseRow[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchDashboardData();
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    await fetchDashboardData(true); // bypass price/Euribor caches
    setRefreshing(false);
  }

  async function handleReset() {
    if (!confirm('Delete ALL transactions? This cannot be undone.')) return;
    setResetting(true);
    try {
      const res = await fetch('/api/dev/reset', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        alert(`Reset failed: ${json.error ?? 'unknown error'}`);
      } else {
        await fetchDashboardData();
      }
    } catch {
      alert('Reset failed: network error.');
    } finally {
      setResetting(false);
    }
  }

  const euro = (n: number) => `€${Math.round(n).toLocaleString('pt-PT')}`;
  const years = (m: number) => `${Math.round(m / 12)} years`;
  const [whole, cents] = total.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split(',');

  if (loading) {
    return <main className="tt-today" aria-busy="true"><div className="tt-total"><p className="tt-dim">Net worth</p><h1>Loading</h1></div></main>;
  }

  const kpis = (
    <>
      <div>
        <dt>FIRE</dt>
        <dd>
          {fireTarget > 0 ? (hideBalance ? '••' : `${Math.floor((total / fireTarget) * 100)}%`) : '—'}
          <small>{fireTarget > 0 ? (hideBalance ? 'of your target' : `of ${euro(fireTarget)}`) : <Link href="/forecast">Set a target</Link>}</small>
        </dd>
      </div>
      <div>
        <dt>Safety net</dt>
        <dd>
          {cashflow?.runwayMonths != null ? `${cashflow.runwayMonths.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} mo` : '—'}
          <small>{cashflow?.runwayMonths != null ? (hideBalance ? 'of spending' : `at ${euro(cashflow.avgMonthlyExpenses)} a month`) : 'needs statements'}</small>
        </dd>
      </div>
      <div>
        <dt>Investing</dt>
        <dd>{hideBalance ? '••••' : euro(monthlyTotal)}<small>a month</small></dd>
      </div>
    </>
  );

  return (
    <main className="tt-today">
      <div className="tt-main">
        <div className="tt-headline">
          <div className="tt-total">
            <p className="tt-dim">Net worth</p>
            <h1>{hideBalance ? '••••••' : <>€{whole}<small>,{cents}</small></>}</h1>
          </div>
          <dl className="tt-kpis">{kpis}</dl>
        </div>

        {total <= 0 ? (
          <div className="tt-veil">
            <p>Nothing here yet. Import a broker statement to see your net worth.</p>
            <Link href="/transactions" className="tt-btn">Import transactions</Link>
          </div>
        ) : hideBalance ? (
          <div className="tt-veil">
            <p>Balances are hidden.</p>
            <button type="button" className="tt-btn" onClick={toggleHide}>Show balances</button>
          </div>
        ) : (
          <>
            <Ladder holdings={holdings.map((h) => ({ name: h.entity, value: h.value }))} total={total} monthly={monthlyTotal} />
            <Trend data={snapshots} />
          </>
        )}

        <section className="tt-panels">
          <div>
            <h2>Each month{hideBalance ? '' : `, ${euro(monthlyTotal)}`}</h2>
            {monthlyBuys.length > 0 ? (
              <>
                <div className="tt-split" aria-hidden="true">{monthlyBuys.map((b) => <i key={b.name} style={{ flexGrow: b.amount }} />)}</div>
                <div className="tt-pairs">{monthlyBuys.map((b) => <div key={b.name}><span>{b.name}</span><b>{hideBalance ? '••••' : euro(b.amount)}</b></div>)}</div>
              </>
            ) : <p className="tt-note">No monthly amounts set. <Link href="/forecast">Add them in Forecast</Link></p>}
          </div>
          <div>
            <h2>Mortgage{loan && loan.balance > 0 && !hideBalance ? `, ${euro(loan.balance)} at ${loanRate.toLocaleString('pt-PT', { maximumFractionDigits: 2 })}%` : ''}</h2>
            {loan && loan.balance > 0 && loanMonths && loanFaster ? (
              <>
                <div className="tt-loan">
                  <span>{years(loanMonths)} on schedule</span>
                  <span style={{ width: `${(loanFaster / loanMonths) * 100}%` }}>{years(loanFaster)} with €{LOAN_EXTRA} extra a month</span>
                </div>
                <Link href="/mortgage">Try other amounts</Link>
              </>
            ) : <p className="tt-note"><Link href="/mortgage">Add your loan</Link> to see when it ends.</p>}
          </div>
        </section>

        <section className="tt-more-figures" aria-label="More figures">
          <dl className="tt-figures">
            <div><dt>Yearly return (XIRR)</dt><dd>{xirrRate == null ? 'Not enough data' : `${(xirrRate * 100).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%`}</dd></div>
            <div><dt>Safe to withdraw at {swr}%</dt><dd>{money(monthlyWithdrawal)} a month</dd></div>
            <div><dt>Fees paid</dt><dd>{money(metrics.totalFees)}</dd></div>
            <div><dt>Operations</dt><dd>{metrics.transactionCount}</dd></div>
          </dl>
        </section>

        <section className="tt-report">
          <h2>Portfolio report</h2>
          <p className="tt-note">A summary without names, accounts or emails, to paste into an AI assistant.</p>
          {report && <textarea readOnly value={report} rows={14} aria-label="Portfolio report" />}
          <div className="tt-actions">
            <button type="button" className="tt-btn" onClick={() => { setReport(buildReport()); setCopied(false); }}>{report ? 'Create again' : 'Create report'}</button>
            {report && <button type="button" className="tt-btn is-quiet" onClick={copyReport}>{copied ? 'Copied' : 'Copy'}</button>}
            {report && <button type="button" className="tt-btn is-quiet" onClick={downloadReport}>Download</button>}
            <button type="button" className="tt-btn is-quiet" onClick={handleRefresh} disabled={refreshing}>{refreshing ? 'Updating prices' : 'Update prices'}</button>
            {isDev && <button type="button" className="tt-btn is-quiet" onClick={handleReset} disabled={resetting}>{resetting ? 'Clearing' : 'Clear database (dev)'}</button>}
          </div>
        </section>
      </div>

      <div className="tt-side">
        <DoNext statementMonths={statementMonths} hasMortgage={!!loan && loan.balance > 0} />
        <Holdings items={holdings} total={total} hidden={hideBalance} />
      </div>
    </main>
  );
}
