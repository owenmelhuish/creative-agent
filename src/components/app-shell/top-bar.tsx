import Link from 'next/link';
import { BrandSelector } from './brand-selector';
import { PrimaryNav } from './primary-nav';
import { ThemeToggle } from './theme-toggle';

export function TopBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-6 px-6">
        <div className="flex items-center gap-5">
          <Link
            href="/"
            className="font-display text-base italic tracking-tight text-foreground"
          >
            PUSH
            <span className="ml-1.5 font-sans text-xs not-italic text-muted-foreground">
              / Creative Director
            </span>
          </Link>
          <div className="h-4 w-px bg-border" aria-hidden />
          <BrandSelector />
        </div>
        <div className="flex items-center gap-3">
          <PrimaryNav />
          <div className="h-4 w-px bg-border" aria-hidden />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
