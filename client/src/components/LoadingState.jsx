import { Loader2 } from 'lucide-react';

function LoadingState({ message = 'Loading…' }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-ink/10 bg-white px-6 py-12 text-center"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
      <p className="mt-3 text-sm text-ink/70">{message}</p>
    </div>
  );
}

export default LoadingState;
