// Six destinations; pages that belong together share one and show as sub-tabs.
export interface NavPage { href: string; label: string }
export interface NavGroup { label: string; pages: NavPage[] }

export const NAV: NavGroup[] = [
  { label: 'Today', pages: [{ href: '/', label: 'Today' }] },
  { label: 'Expenses', pages: [{ href: '/expenses', label: 'Expenses' }] },
  { label: 'Ledger', pages: [{ href: '/transactions', label: 'Transactions' }] },
  { label: 'Plan', pages: [{ href: '/forecast', label: 'Forecast' }, { href: '/pension', label: 'Pension' }, { href: '/house', label: 'Buy a house' }] },
  { label: 'Mortgage', pages: [{ href: '/mortgage', label: 'Mortgage' }] },
  { label: 'More', pages: [{ href: '/more', label: 'Settings' }, { href: '/lego', label: 'Lego' }, { href: '/legacy', label: 'Legacy' }] },
];

export const groupOf = (pathname: string) => NAV.find((g) => g.pages.some((p) => p.href === pathname));
