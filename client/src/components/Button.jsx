import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary: 'bg-primary text-white hover:bg-primary/90 focus-visible:ring-primary border-transparent',
  secondary:
    'bg-secondary text-primary hover:bg-secondary/80 focus-visible:ring-primary border-primary/15',
  outline: 'bg-white text-ink hover:bg-background focus-visible:ring-primary border-ink/15',
  danger: 'bg-accent text-white hover:bg-accent/90 focus-visible:ring-accent border-transparent',
  ghost: 'bg-transparent text-ink/75 hover:bg-ink/5 hover:text-ink focus-visible:ring-primary border-transparent',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-5 py-2.5 text-sm gap-2',
};

function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center rounded-lg border font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export default Button;
