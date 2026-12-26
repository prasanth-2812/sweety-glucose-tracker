import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const STYLES = {
  success: {
    container: 'border-primary/25 bg-secondary text-ink',
    icon: 'text-primary',
    Component: CheckCircle2,
  },
  error: {
    container: 'border-accent/40 bg-accent/10 text-ink',
    icon: 'text-accent',
    Component: AlertCircle,
  },
  info: {
    container: 'border-ink/15 bg-white text-ink',
    icon: 'text-primary',
    Component: Info,
  },
};

function StatusNotice({ variant = 'info', message, onDismiss, className = '' }) {
  if (!message) return null;

  const { container, icon, Component } = STYLES[variant] || STYLES.info;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${container} ${className}`}
    >
      <Component className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden="true" />
      <p className="flex-1 leading-relaxed">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded p-0.5 text-ink/55 hover:bg-ink/5 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default StatusNotice;
