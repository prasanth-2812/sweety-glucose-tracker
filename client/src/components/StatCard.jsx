function StatCard({ label, value, unit, hint, icon: Icon }) {
  return (
    <div className="rounded-xl border border-ink/10 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-ink/60">{label}</p>
        {Icon && (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            aria-hidden="true"
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums">
          {value}
        </span>
        {unit && value !== '—' && <span className="text-xs font-medium text-ink/60">{unit}</span>}
      </div>
      {hint && <p className="mt-1.5 text-xs text-ink/60">{hint}</p>}
    </div>
  );
}

export default StatCard;
