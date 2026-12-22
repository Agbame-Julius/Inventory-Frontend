import type { ReactNode } from 'react';
import { BarChart3, HandCoins, ShieldCheck } from 'lucide-react';
import { BoxLogo } from '../../components/ui/Icons';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { APP_NAME } from '../../lib/appName';

const POINTS = [
  { icon: BarChart3, text: 'Sales, profit and stock at a glance' },
  { icon: HandCoins, text: 'Credit sales and supplier bills in one place' },
  { icon: ShieldCheck, text: "Each business sees only its own data" },
];

/** The frame of the sign-in and set-password screens: a brand panel on large screens, the form card. */
export function AuthShell({ title, subtitle, children, footer }: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh bg-background">
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-white/10 p-1.5 ring-1 ring-white/20">
            <svg width={28} height={28} viewBox="0 0 32 32" aria-hidden>
              <path d="M8 12l8-4 8 4v9l-8 4-8-4z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
              <path d="M8 12l8 4 8-4M16 16v9" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-lg font-semibold">{APP_NAME}</span>
        </div>
        <div>
          <p className="max-w-sm text-3xl font-semibold leading-tight tracking-tight">
            Know what you sell, what you hold and who owes you.
          </p>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-indigo-50">
                <span className="flex size-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-4" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-indigo-100">Multi-business inventory, sales and credit.</p>
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 size-80 rounded-full bg-white/10 blur-2xl" />
      </aside>

      <main className="relative flex flex-1 items-center justify-center px-4 py-10">
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center text-center lg:items-start lg:text-left">
            <span className="lg:hidden">
              <BoxLogo width={44} height={44} />
            </span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground lg:mt-0">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted-foreground lg:text-left">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
