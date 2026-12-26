import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MAX_READINGS_PER_DAY } from '../constants/readingSlots';
import {
  createReading,
  deleteReading,
  updateReading,
} from '../services/readingService';
import { getDailyReport } from '../services/reportService';
import { getApiErrorMessage } from '../services/api';
import {
  formatAverage,
  formatDisplayDate,
  formatGlucose,
  getTodayDateString,
} from '../utils/dateUtils';
import Button from '../components/Button';
import StatCard from '../components/StatCard';
import StatusNotice from '../components/StatusNotice';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';
import ReadingForm from '../components/ReadingForm';
import ConfirmDialog from '../components/ConfirmDialog';

function DashboardPage() {
  const { user } = useAuth();
  const today = getTodayDateString();

  const [selectedDate, setSelectedDate] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const [formState, setFormState] = useState({
    open: false,
    mode: 'create',
    reading: null,
    slot: 'morning_fasting',
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDailyReport = useCallback(async (date, signal) => {
    setLoading(true);
    setError('');

    try {
      const data = await getDailyReport(date, signal);
      setReport(data);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setError(getApiErrorMessage(err, 'Unable to load daily summary.'));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDailyReport(selectedDate, controller.signal);

    return () => {
      controller.abort();
    };
  }, [selectedDate, loadDailyReport]);

  function openAddModal(slot = 'morning_fasting') {
    const firstEmptySlot =
      report?.slots?.find((entry) => !entry.reading)?.slot || slot;
    setFormState({
      open: true,
      mode: 'create',
      reading: null,
      slot: slot || firstEmptySlot,
    });
  }

  function openEditModal(reading) {
    setFormState({
      open: true,
      mode: 'edit',
      reading,
      slot: reading.slot,
    });
  }

  function closeForm() {
    setFormState((prev) => ({ ...prev, open: false }));
  }

  async function handleFormSubmit(payload) {
    if (formState.mode === 'edit' && formState.reading) {
      await updateReading(formState.reading.id, payload);
      setNotice({ variant: 'success', message: 'Reading updated successfully.' });
    } else {
      await createReading(payload);
      setNotice({ variant: 'success', message: 'Reading added successfully.' });
    }

    closeForm();

    if (payload.date !== selectedDate) {
      setSelectedDate(payload.date);
    } else {
      await loadDailyReport(selectedDate);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;

    setDeleting(true);
    try {
      await deleteReading(deleteTarget.id);
      setDeleteTarget(null);
      setNotice({ variant: 'success', message: 'Reading deleted successfully.' });
      await loadDailyReport(selectedDate);
    } catch (err) {
      setNotice({
        variant: 'error',
        message: getApiErrorMessage(err, 'Unable to delete reading.'),
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const summary = report?.summary || {
    highest: null,
    lowest: null,
    average: null,
    count: 0,
  };
  const progressPercent = Math.min(
    100,
    Math.round((summary.count / MAX_READINGS_PER_DAY) * 100)
  );
  const firstEmptySlot =
    report?.slots?.find((entry) => !entry.reading)?.slot || 'morning_fasting';

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Hello, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-ink/65">
            Showing readings for{' '}
            <span className="font-medium text-ink">
              {formatDisplayDate(selectedDate)}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="dashboard-date" className="sr-only">
            Selected date
          </label>
          <input
            id="dashboard-date"
            type="date"
            max={today}
            value={selectedDate}
            onChange={(event) => {
              if (event.target.value) {
                setSelectedDate(event.target.value);
              }
            }}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
          <Button onClick={() => openAddModal(firstEmptySlot)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add reading
          </Button>
        </div>
      </section>

      <StatusNotice
        variant={notice?.variant}
        message={notice?.message}
        onDismiss={() => setNotice(null)}
      />

      {loading && <LoadingState message="Loading daily summary…" />}

      {!loading && error && (
        <ErrorState message={error} onRetry={() => loadDailyReport(selectedDate)} />
      )}

      {!loading && !error && report && (
        <>
          <section
            aria-label="Daily glucose summary"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <StatCard
              label="Average"
              value={formatAverage(summary.average)}
              unit="mg/dL"
              hint="Rounded to 1 decimal place"
              icon={Activity}
            />
            <StatCard
              label="Highest"
              value={formatGlucose(summary.highest)}
              unit="mg/dL"
              hint={summary.count > 0 ? 'Peak reading for this day' : 'No reading yet'}
              icon={ArrowUp}
            />
            <StatCard
              label="Lowest"
              value={formatGlucose(summary.lowest)}
              unit="mg/dL"
              hint={summary.count > 0 ? 'Lowest reading for this day' : 'No reading yet'}
              icon={ArrowDown}
            />
            <StatCard
              label="Recorded"
              value={`${summary.count} / ${MAX_READINGS_PER_DAY}`}
              hint={
                summary.count === MAX_READINGS_PER_DAY
                  ? 'All four daily slots recorded'
                  : `${MAX_READINGS_PER_DAY - summary.count} slot(s) remaining`
              }
              icon={CheckCircle2}
            />
          </section>

          <section className="rounded-xl border border-ink/10 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">Daily reading progress</p>
              <span className="text-xs font-medium text-primary tabular-nums">
                {summary.count} of {MAX_READINGS_PER_DAY} recorded
              </span>
            </div>
            <div
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-secondary"
              role="progressbar"
              aria-valuenow={summary.count}
              aria-valuemin={0}
              aria-valuemax={MAX_READINGS_PER_DAY}
              aria-label="Daily reading progress"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </section>

          {summary.count === 0 && (
            <EmptyState
              title="No readings recorded for this day"
              description="Use the Add reading button or choose one of the four daily slots below to log a measurement."
              action={
                <Button onClick={() => openAddModal('morning_fasting')}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add first reading
                </Button>
              }
            />
          )}

          <section aria-label="Daily time slots" className="space-y-3">
            <h2 className="text-base font-semibold text-ink">Daily slots</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {report.slots.map(({ slot, label, reading }) => {
                const recorded = Boolean(reading);

                return (
                  <article
                    key={slot}
                    className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-xs ${
                      recorded ? 'border-primary/25' : 'border-ink/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-ink">{label}</h3>
                        <p className="mt-1 text-xs text-ink/60">
                          {recorded ? 'Recorded' : 'Not recorded'}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          recorded
                            ? 'bg-secondary text-primary'
                            : 'bg-background text-ink/60'
                        }`}
                      >
                        {recorded ? 'Recorded' : 'Empty'}
                      </span>
                    </div>

                    <div className="mt-5 flex items-end justify-between gap-3">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-semibold text-ink tabular-nums">
                          {recorded ? reading.value : '—'}
                        </span>
                        {recorded && (
                          <span className="text-xs font-medium text-ink/60">mg/dL</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {recorded ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditModal(reading)}
                              aria-label={`Edit ${label} reading`}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteTarget(reading)}
                              aria-label={`Delete ${label} reading`}
                              className="text-accent hover:bg-accent/10 hover:text-accent"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openAddModal(slot)}
                            aria-label={`Add ${label} reading`}
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Add
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}

      <ReadingForm
        open={formState.open}
        mode={formState.mode}
        initialReading={formState.reading}
        defaultDate={selectedDate}
        defaultSlot={formState.slot}
        onSubmit={handleFormSubmit}
        onClose={closeForm}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete reading?"
        description={
          deleteTarget
            ? `This will permanently remove your ${deleteTarget.value} mg/dL reading from ${formatDisplayDate(deleteTarget.date)}.`
            : ''
        }
        confirmLabel="Delete reading"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default DashboardPage;
