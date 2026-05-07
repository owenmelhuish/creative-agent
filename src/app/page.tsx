'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, BookMarked, CalendarDays, Sparkles } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';

const links = [
  { href: '/sessions/new', label: 'New session', icon: Sparkles },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/library', label: 'Library', icon: BookMarked },
];

export default function HomePage() {
  const { brands, currentBrand } = useBrand();

  if (brands.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-2xl space-y-4"
      >
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 0 — Setup
        </p>
        <h1 className="font-display text-4xl italic tracking-tight">
          No brands seeded yet.
        </h1>
        <p className="text-sm text-muted-foreground">
          Run <code className="font-mono text-xs">npm run seed</code> to insert the
          two starter brand records, then refresh.
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col gap-12"
    >
      <div className="flex flex-col gap-3">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          {currentBrand?.name ?? 'Workspace'}
        </p>
        <h1 className="font-display text-5xl italic leading-[1.05] tracking-tight">
          Ready when you are.
        </h1>
        <p className="max-w-prose text-base leading-relaxed text-muted-foreground">
          Start a new session, review what's scheduled, or maintain the brand
          library.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center justify-between gap-4 rounded-xl border border-border bg-surface px-5 py-4 transition hover:border-foreground/40"
          >
            <span className="flex items-center gap-3 text-sm">
              <Icon className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium tracking-tight">{label}</span>
            </span>
            <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
          </Link>
        ))}
      </div>

      {currentBrand && (
        <p className="text-xs text-muted-foreground">
          Tip — switch brands any time from the top bar. The library and calendar
          retune to whatever's selected.
        </p>
      )}
    </motion.div>
  );
}
