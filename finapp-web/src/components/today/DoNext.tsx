'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { buildTasks, loadTasks, saveTasks, type Task, type TaskStore } from '../../lib/tasks';

const SHOWN = 4;

export default function DoNext({ statementMonths, hasMortgage }: { statementMonths: Set<string>; hasMortgage: boolean }) {
  const [store, setStore] = useState<TaskStore | null>(null);
  const [ticked, setTicked] = useState<Task[]>([]);      // ticked now: stay visible so a slip can be undone
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const [what, setWhat] = useState('');
  const [date, setDate] = useState('');

  useEffect(() => { setStore(loadTasks()); }, []);
  const tasks = useMemo(
    () => (store ? buildTasks(new Date(), { statementMonths, hasMortgage, store }) : []),
    [store, statementMonths, hasMortgage],
  );
  if (!store) return <section className="tt-do" aria-busy="true"><h2>Do next</h2></section>;

  const update = (next: TaskStore) => { setStore(next); saveTasks(next); };
  const tick = (t: Task) => {
    setTicked((p) => [...p, t]);
    update({ done: { ...store.done, [t.id]: true }, custom: store.custom });
  };
  const untick = (t: Task) => {
    setTicked((p) => p.filter((x) => x.id !== t.id));
    const done = { ...store.done }; delete done[t.id];
    update({ done, custom: store.custom });
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!what.trim() || !date) return;
    // Finished one-off tasks are cleared here so the saved list cannot grow forever.
    const kept = store.custom.filter((c) => !store.done[c.id]);
    update({ done: store.done, custom: [...kept, { id: `own-${Date.now()}`, what: what.trim(), date }] });
    setWhat(''); setDate(''); setAdding(false);
  };

  const visible = all ? tasks : tasks.slice(0, SHOWN);
  const row = (t: Task, isDone: boolean) => (
    <li key={t.id} className={isDone ? 'is-done' : ''}>
      <label>
        <input type="checkbox" checked={isDone} onChange={() => (isDone ? untick(t) : tick(t))} aria-label={`Done: ${t.what}`} />
      </label>
      {t.href && !isDone ? <Link href={t.href}>{t.what}</Link> : <span>{t.what}</span>}
      <b>{t.late && !isDone ? 'Late' : t.due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</b>
    </li>
  );

  return (
    <section className="tt-do">
      <div className="tt-do-head">
        <h2>Do next</h2>
        <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>{adding ? 'Cancel' : 'Add'}</button>
      </div>
      {adding && (
        <form onSubmit={add}>
          <input id="task-what" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="What needs doing" aria-label="What needs doing" maxLength={80} required />
          <input id="task-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Due date" required />
          <button type="submit">Save</button>
        </form>
      )}
      <ul>
        {ticked.filter((t) => store.done[t.id]).map((t) => row(t, true))}
        {visible.map((t) => row(t, false))}
      </ul>
      {tasks.length > SHOWN && (
        <button type="button" className="tt-do-more" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `${tasks.length - SHOWN} more`}</button>
      )}
    </section>
  );
}
