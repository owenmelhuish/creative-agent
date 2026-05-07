export default function HomePage() {
  return (
    <div className="max-w-2xl space-y-6">
      <p className="font-display text-xs italic uppercase tracking-[0.2em] text-muted-foreground">
        Stage 0 — App shell
      </p>
      <h1 className="font-display text-5xl italic leading-[1.05] tracking-tight">
        Ready when you are.
      </h1>
      <p className="text-base leading-relaxed text-muted-foreground">
        Start a new session, review what's scheduled, or maintain the brand
        library. The pipelines, generation, and admin surfaces arrive in later
        weeks of the build sequence — see <code className="font-mono text-xs">SPEC-2.md</code>{' '}
        §8.
      </p>
    </div>
  );
}
