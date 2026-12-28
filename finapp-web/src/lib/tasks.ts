// "Do next" list on the Today page. Recurring tasks are worked out from the date
// and the ledger; one-off tasks and ticks are kept on this device.

export interface Task { id: string; what: string; due: Date; href?: string; late: boolean; custom?: boolean }
export interface CustomTask { id: string; what: string; date: string }   // date = YYYY-MM-DD
export interface TaskStore { done: Record<string, true>; custom: CustomTask[] }

const KEY = 'finapp_tasks';
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const at = (now: Date, addMonths: number, day: number) => new Date(now.getFullYear(), now.getMonth() + addMonths, day);

export function loadTasks(): TaskStore {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { done: s.done ?? {}, custom: Array.isArray(s.custom) ? s.custom : [] };
  } catch { return { done: {}, custom: [] }; }
}
export function saveTasks(s: TaskStore) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

export function buildTasks(
  now: Date,
  opts: { statementMonths: Set<string>; hasMortgage: boolean; store: TaskStore },
): Task[] {
  const { statementMonths, hasMortgage, store } = opts;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const list: Omit<Task, 'late'>[] = [];
  const done = (id: string) => !!store.done[id];

  // Last month's bank statements, usually ready on the 3rd. Once they are in the
  // ledger the task moves on to the current month by itself.
  const prev = at(now, -1, 1);
  const lastIn = statementMonths.has(ym(prev)) || done(`import-${ym(prev)}`);
  const month = lastIn ? at(now, 0, 1) : prev;
  list.push({
    id: `import-${ym(month)}`,
    what: `Import ${month.toLocaleString('en-GB', { month: 'long' })} statements`,
    due: new Date(month.getFullYear(), month.getMonth() + 1, 3),
    href: '/expenses',
  });

  // Savings plans run at the start of the month; stop asking after the 20th.
  const plansNow = now.getDate() <= 20 && !done(`plans-${ym(now)}`);
  const plans = at(now, plansNow ? 0 : 1, 4);
  list.push({ id: `plans-${ym(plans)}`, what: 'Check your savings plans ran', due: plans, href: '/transactions' });

  if (hasMortgage) {
    const potNow = !done(`pot-${ym(now)}`);
    const pot = at(now, potNow ? 1 : 2, 0);   // last day of the month
    list.push({ id: `pot-${ym(pot)}`, what: 'Set aside mortgage money', due: pot, href: '/mortgage' });
    // Yearly early repayment: raised six weeks ahead, because banks need notice.
    const yearly = new Date(now.getFullYear(), 11, 15);
    const days = (yearly.getTime() - today.getTime()) / 86_400_000;
    if (days >= 0 && days <= 45) {
      list.push({ id: `repay-${now.getFullYear()}`, what: 'Arrange the yearly mortgage repayment', due: yearly, href: '/mortgage' });
    }
  }

  for (const c of store.custom) {
    const [y, m, d] = c.date.split('-').map(Number);
    list.push({ id: c.id, what: c.what, due: new Date(y, m - 1, d), custom: true });
  }

  return list
    .filter((t) => !done(t.id))
    .map((t) => ({ ...t, late: t.due < today }))
    .sort((a, b) => a.due.getTime() - b.due.getTime());
}
