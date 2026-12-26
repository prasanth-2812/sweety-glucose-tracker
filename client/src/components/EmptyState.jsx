import { ClipboardList } from 'lucide-react';

function EmptyState({ title, description, action, icon: Icon = ClipboardList }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink/20 bg-white px-6 py-12 text-center">
      <div
        className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary"
        aria-hidden="true"
      >
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink/65">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export default EmptyState;
