'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import EyeToggle from './EyeToggle';
import CommandBar from './CommandBar';
import ErrorBoundary from './ErrorBoundary';
import DevErrorOverlay from './DevErrorOverlay';
import { NAV, groupOf } from '../lib/nav';
import { createSupabaseBrowserClient } from '../lib/supabase-browser';
import type { User } from '@supabase/supabase-js';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const supabase = createSupabaseBrowserClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  // Logged out (login / unauthorized): no chrome.
  if (!user) return <ErrorBoundary>{children}</ErrorBoundary>;

  const group = groupOf(pathname);

  return (
    <div className="tt-app min-h-screen">
      <header className="tt-top">
        <Link href="/" className="tt-brand">finapp</Link>
        {/* One nav for both sizes: fixed to the bottom on a phone, inline on a computer. */}
        <nav className="tt-nav" aria-label="Main">
          {NAV.map((g) => (
            <Link key={g.label} href={g.pages[0].href} aria-current={g === group ? 'page' : undefined}>{g.label}</Link>
          ))}
        </nav>
        <CommandBar />
        <div className="tt-tools"><EyeToggle /></div>
      </header>
      {group && group.pages.length > 1 && (
        <nav className="tt-sub" aria-label={group.label}>
          {group.pages.map((p) => (
            <Link key={p.href} href={p.href} aria-current={p.href === pathname ? 'page' : undefined}>{p.label}</Link>
          ))}
        </nav>
      )}
      <div className="tt-body">
        <ErrorBoundary>{children}</ErrorBoundary>
      </div>
      <DevErrorOverlay />
    </div>
  );
}
