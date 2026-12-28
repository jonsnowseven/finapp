'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { NAV } from '../lib/nav';
import { useHideBalance } from '../lib/useHideBalance';

// Keyboard way around the app on a computer: press "/" and type a page or action.
export default function CommandBar() {
  const router = useRouter();
  const { toggle, hidden } = useHideBalance();
  const { resolvedTheme, setTheme } = useTheme();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  const commands = useMemo(() => [
    ...NAV.flatMap((g) => g.pages.map((p) => ({ name: p.label, words: `${g.label} ${p.href}`, run: () => router.push(p.href) }))),
    { name: 'Import statements', words: 'expenses bank', run: () => router.push('/expenses') },
    { name: 'Import broker transactions', words: 'degiro trade republic banco invest', run: () => router.push('/transactions') },
    { name: hidden ? 'Show balances' : 'Hide balances', words: 'hide show eye private', run: toggle },
    { name: resolvedTheme === 'dark' ? 'Light theme' : 'Dark theme', words: 'theme dark light', run: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark') },
  ], [router, toggle, hidden, resolvedTheme, setTheme]);

  const q = text.trim().toLowerCase();
  const matches = commands.filter((c) => `${c.name} ${c.words}`.toLowerCase().includes(q)).slice(0, 8);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault(); ref.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const close = () => { setText(''); setOpen(false); setPick(0); ref.current?.blur(); };
  const run = (i: number) => { const c = matches[i]; if (c) { close(); c.run(); } };

  return (
    <div className="tt-cmd">
      <b aria-hidden="true">&gt;</b>
      <input ref={ref} id="command" type="text" role="combobox" autoComplete="off" value={text}
        aria-label="Go to a page or run an action" aria-expanded={open} aria-controls="command-list"
        aria-activedescendant={open && matches[pick] ? `command-${pick}` : undefined}
        placeholder="Press / to jump anywhere"
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onChange={(e) => { setText(e.target.value); setPick(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setPick((p) => Math.min(p + 1, matches.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setPick((p) => Math.max(p - 1, 0)); }
          else if (e.key === 'Enter') run(pick);
          else if (e.key === 'Escape') close();
        }} />
      {open && (
        <ul id="command-list" role="listbox" aria-label="Pages and actions">
          {matches.map((c, i) => (
            <li key={c.name} id={`command-${i}`} role="option" aria-selected={i === pick}
              onMouseEnter={() => setPick(i)} onMouseDown={(e) => { e.preventDefault(); run(i); }}>{c.name}</li>
          ))}
          {!matches.length && <li role="option" aria-selected="false" aria-disabled="true">Nothing matches</li>}
        </ul>
      )}
    </div>
  );
}
