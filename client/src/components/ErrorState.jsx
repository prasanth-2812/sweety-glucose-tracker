import { AlertCircle } from 'lucide-react';
import Button from './Button';

function ErrorState({ message = 'Unable to load data.', onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-accent/30 bg-white px-6 py-12 text-center"
    >
      <div
        className="flex h-11 w-11 items-center justify-center rounded-full bg-accent/15 text-accent"
        aria-hidden="true"
      >
        <AlertCircle className="h-5 w-5" />
      </div>
      <p className="mt-3 max-w-md text-sm text-ink/80">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      )}
    </div>
  );
}

export default ErrorState;
