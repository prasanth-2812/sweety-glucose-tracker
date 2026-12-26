import { useCallback, useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import {
  getReminderPreferences,
  saveReminderPreferences,
} from '../services/reminderService';
import { getApiErrorMessage } from '../services/api';
import Button from '../components/Button';
import StatusNotice from '../components/StatusNotice';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';

const SLOT_FIELDS = [
  { key: 'morningFastingTime', label: 'Morning (fasting)' },
  { key: 'afterBreakfastTime', label: 'After breakfast' },
  { key: 'afterLunchTime', label: 'After lunch' },
  { key: 'afterDinnerTime', label: 'After dinner' },
];

function RemindersPage() {
  const [form, setForm] = useState({
    enabled: false,
    morningFastingTime: '07:30',
    afterBreakfastTime: '10:00',
    afterLunchTime: '14:30',
    afterDinnerTime: '21:00',
    timezone: 'Asia/Kolkata',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const loadPreferences = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const data = await getReminderPreferences(signal);
      setForm({
        enabled: Boolean(data.preferences.enabled),
        morningFastingTime: data.preferences.morningFastingTime,
        afterBreakfastTime: data.preferences.afterBreakfastTime,
        afterLunchTime: data.preferences.afterLunchTime,
        afterDinnerTime: data.preferences.afterDinnerTime,
        timezone: data.preferences.timezone || 'Asia/Kolkata',
      });
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setError(getApiErrorMessage(err, 'Unable to load reminder preferences.'));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadPreferences(controller.signal);
    return () => controller.abort();
  }, [loadPreferences]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setNotice(null);
    setFieldErrors({});
    try {
      const data = await saveReminderPreferences(form);
      setForm({
        enabled: Boolean(data.preferences.enabled),
        morningFastingTime: data.preferences.morningFastingTime,
        afterBreakfastTime: data.preferences.afterBreakfastTime,
        afterLunchTime: data.preferences.afterLunchTime,
        afterDinnerTime: data.preferences.afterDinnerTime,
        timezone: data.preferences.timezone,
      });
      setNotice({ variant: 'success', message: 'Reminder preferences saved.' });
    } catch (err) {
      const responseErrors = err.response?.data?.errors;
      if (responseErrors && typeof responseErrors === 'object') {
        setFieldErrors(responseErrors);
      }
      setNotice({
        variant: 'error',
        message: getApiErrorMessage(err, 'Unable to save reminder preferences.'),
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingState message="Loading reminder preferences…" />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => loadPreferences()} />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-xl border border-ink/10 bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            aria-hidden="true"
          >
            <BellRing className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Reminder preferences
            </h1>
            <p className="mt-1 text-sm text-ink/65">
              Configure daily reminder times for your four glucose reading slots. Reminders
              are delivered strictly as <strong>in-app notifications</strong> via the
              header notification bell (no email or SMS delivery).
            </p>
          </div>
        </div>
      </section>

      <StatusNotice
        variant={notice?.variant}
        message={notice?.message}
        onDismiss={() => setNotice(null)}
      />

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-ink/10 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center justify-between gap-4 rounded-lg border border-ink/10 bg-background p-4">
          <div>
            <label htmlFor="reminders-enabled" className="text-sm font-semibold text-ink">
              Enable daily reminders
            </label>
            <p className="mt-0.5 text-xs text-ink/60">
              Reminders are skipped automatically if a reading is already logged for that slot.
            </p>
          </div>
          <input
            id="reminders-enabled"
            type="checkbox"
            checked={form.enabled}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, enabled: event.target.checked }))
            }
            className="h-5 w-5 rounded border-ink/25 accent-primary focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SLOT_FIELDS.map(({ key, label }) => (
            <div key={key}>
              <label htmlFor={key} className="mb-1.5 block text-sm font-medium text-ink">
                {label}
              </label>
              <input
                id={key}
                type="time"
                value={form[key]}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, [key]: event.target.value }))
                }
                disabled={!form.enabled}
                className="block w-full rounded-lg border border-ink/15 bg-white px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:bg-background disabled:text-ink/50"
              />
              {fieldErrors[key] && (
                <p role="alert" className="mt-1 text-xs font-medium text-accent">
                  {fieldErrors[key]}
                </p>
              )}
            </div>
          ))}
        </div>

        <div>
          <label htmlFor="reminder-timezone" className="mb-1.5 block text-sm font-medium text-ink">
            Timezone
          </label>
          <input
            id="reminder-timezone"
            type="text"
            value={form.timezone}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, timezone: event.target.value }))
            }
            className="block w-full max-w-xs rounded-lg border border-ink/15 bg-white px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
          {fieldErrors.timezone && (
            <p role="alert" className="mt-1 text-xs font-medium text-accent">
              {fieldErrors.timezone}
            </p>
          )}
          <p className="mt-1.5 text-xs text-ink/60">
            IANA timezone used by the BullMQ reminder worker (default: Asia/Kolkata).
          </p>
        </div>

        <div className="flex justify-end border-t border-ink/10 pt-4">
          <Button type="submit" loading={saving}>
            Save preferences
          </Button>
        </div>
      </form>
    </div>
  );
}

export default RemindersPage;
