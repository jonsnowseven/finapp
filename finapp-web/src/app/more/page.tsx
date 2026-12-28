'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { useHideBalance } from '../../lib/useHideBalance';
import { createSupabaseBrowserClient } from '../../lib/supabase-browser';

const THEMES = [{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'Auto' }];

export default function MorePage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { hidden, toggle } = useHideBalance();
  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState('');
  const supabase = createSupabaseBrowserClient();

  useEffect(() => {
    setMounted(true);   // the saved theme is only known in the browser
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  return (
    <main className="tt-settings">
      <h1>Settings</h1>
      <div>
        <span>Theme</span>
        <span className="tt-choice" role="group" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={mounted && theme === t.id} onClick={() => setTheme(t.id)}>{t.label}</button>
          ))}
        </span>
      </div>
      <div>
        <span>Balances</span>
        <button type="button" className="tt-btn is-quiet" onClick={toggle}>{hidden ? 'Show' : 'Hide'}</button>
      </div>
      <div>
        <span>{email || 'Signed in'}</span>
        <button type="button" className="tt-btn is-quiet" onClick={signOut}>Sign out</button>
      </div>
    </main>
  );
}
