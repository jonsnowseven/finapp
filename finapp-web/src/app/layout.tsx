import './globals.css';
import './terminal.css';
import { Martian_Mono } from 'next/font/google';
import { ThemeProvider } from '../components/ThemeProvider';
import AppShell from '../components/AppShell';

// One typeface throughout, set narrow (see globals.css). Self-hosted by next/font.
const mono = Martian_Mono({ subsets: ['latin'], axes: ['wdth'], variable: '--font-mono', display: 'swap' });

export const metadata = {
  title: 'FinApp',
  description: 'Personal Financial Portfolio Monitor',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={mono.variable}>
      <body className="min-h-screen bg-gray-50 dark:bg-void text-gray-900 dark:text-ink font-sans antialiased transition-colors duration-200">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
