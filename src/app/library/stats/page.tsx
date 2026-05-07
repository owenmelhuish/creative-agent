export default function StatsPage() {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">Stats</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Acceptance rate over time, count of approved posts, top rejection
          reasons, week-over-week trendline. Real implementation lands in Week 7
          once we have decision data flowing through{' '}
          <code className="font-mono text-xs">card_decisions</code>.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { label: 'Acceptance rate', value: '—', sub: 'last 30 days' },
          { label: 'Approved posts', value: '—', sub: 'lifetime' },
          { label: 'Top rejection reason', value: '—', sub: 'last 30 days' },
        ].map((s) => (
          <div
            key={s.label}
            className="flex flex-col gap-1 rounded-lg border border-dashed border-border bg-surface px-5 py-4"
          >
            <span className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
              {s.label}
            </span>
            <span className="font-display text-2xl italic tracking-tight text-muted-foreground">
              {s.value}
            </span>
            <span className="text-[11px] text-muted-foreground/70">{s.sub}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
