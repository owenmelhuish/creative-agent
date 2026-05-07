'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

type SectionLink = { href: string; label: string };
type SectionGroup = { label: string; items: SectionLink[] };

const groups: SectionGroup[] = [
  {
    label: 'Knowledge',
    items: [
      { href: '/library/foundation', label: 'Foundation' },
      { href: '/library/voice', label: 'Voice & Tone' },
      { href: '/library/audience', label: 'Audience' },
      { href: '/library/visual', label: 'Visual Identity' },
    ],
  },
  {
    label: 'Catalog',
    items: [
      { href: '/library/products', label: 'Products' },
      { href: '/library/claims', label: 'Forbidden Claims' },
      { href: '/library/references', label: 'Reference Posts' },
      { href: '/library/grid', label: 'Brand Grid' },
    ],
  },
  {
    label: 'Insights',
    items: [{ href: '/library/stats', label: 'Stats' }],
  },
];

export function LibrarySidebar() {
  const pathname = usePathname();
  return (
    <nav className="flex w-48 shrink-0 flex-col gap-7 text-sm">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1.5">
          <div className="font-display text-[10px] italic uppercase tracking-[0.22em] text-muted-foreground">
            {group.label}
          </div>
          <ul className="flex flex-col">
            {group.items.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      '-mx-2 block rounded px-2 py-1 transition',
                      active
                        ? 'text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
