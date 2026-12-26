import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Filter, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { getSlotLabel } from '../constants/readingSlots';
import {
  createReading,
  deleteReading,
  listReadings,
  updateReading,
} from '../services/readingService';
import { getApiErrorMessage } from '../services/api';
import { formatDisplayDate, getTodayDateString } from '../utils/dateUtils';
import Button from '../components/Button';
import StatusNotice from '../components/StatusNotice';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';
import ReadingForm from '../components/ReadingForm';
import ConfirmDialog from '../components/ConfirmDialog';

const PAGE_SIZE = 20;

function ReadingsPage() {
  const today = getTodayDateString();

  const [filterMode, setFilterMode] = useState('all');
  const [singleDate, setSingleDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({});
  const [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState('');

  const [readings, setReadings] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    totalCount: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const [formState, setFormState] = useState({
    open: false,
    mode: 'create',
    reading: null,
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchReadings = useCallback(async (filters, targetPage, signal) => {
    setLoading(true);
    setError('');

    try {
      const data = await listReadings(
        { ...filters, page: targetPage, limit: PAGE_SIZE },
        signal
      );
      setReadings(data.readings);
      if (data.pagination) {
        setPagination(data.pagination);
      } else {
        setPagination({
          page: 1,
          limit: PAGE_SIZE,
          totalCount: data.count,
          totalPages: data.count > 0 ? 1 : 0,
        });
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setError(getApiErrorMessage(err, 'Unable to load readings history.'));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchReadings(appliedFilters, page, controller.signal);

    return () => {
      controller.abort();
    };
  }, [appliedFilters, page, fetchReadings]);

  function handleApplyFilters(event) {
    event.preventDefault();
    setFilterError('');

    if (filterMode === 'date') {
      if (!singleDate) {
        setFilterError('Please select a date to filter.');
        return;
      }
      setPage(1);
      setAppliedFilters({ date: singleDate });
      return;
    }

    if (filterMode === 'range') {
      if (!startDate || !endDate) {
        setFilterError('Please select both a start date and an end date.');
        return;
      }
      if (startDate > endDate) {
        setFilterError('Start date cannot be later than end date.');
        return;
      }
      setPage(1);
      setAppliedFilters({ startDate, endDate });
      return;
    }

    setPage(1);
    setAppliedFilters({});
  }

  function handleResetFilters() {
    setFilterMode('all');
    setSingleDate('');
    setStartDate('');
    setEndDate('');
    setFilterError('');
    setPage(1);
    setAppliedFilters({});
  }

  async function handleFormSubmit(payload) {
    if (formState.mode === 'edit' && formState.reading) {
      await updateReading(formState.reading.id, payload);
      setNotice({ variant: 'success', message: 'Reading updated successfully.' });
    } else {
      await createReading(payload);
      setNotice({ variant: 'success', message: 'Reading added successfully.' });
    }

    setFormState({ open: false, mode: 'create', reading: null });
    await fetchReadings(appliedFilters, page);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;

    setDeleting(true);
    try {
      await deleteReading(deleteTarget.id);
      setDeleteTarget(null);
      setNotice({ variant: 'success', message: 'Reading deleted successfully.' });

      const nextPage = readings.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        await fetchReadings(appliedFilters, page);
      }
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

  const totalCount = pagination.totalCount;
  const totalPages = pagination.totalPages;
  const rangeStart = totalCount === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const rangeEnd = totalCount === 0 ? 0 : rangeStart + readings.length - 1;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">All readings</h1>
          <p className="mt-0.5 text-sm text-ink/65">
            {loading
              ? 'Loading records…'
              : totalCount === 0
                ? '0 readings found'
                : `Showing ${rangeStart}–${rangeEnd} of ${totalCount} reading${totalCount === 1 ? '' : 's'}`}
          </p>
        </div>
        <Button onClick={() => setFormState({ open: true, mode: 'create', reading: null })}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add reading
        </Button>
      </section>

      <StatusNotice
        variant={notice?.variant}
        message={notice?.message}
        onDismiss={() => setNotice(null)}
      />

      <section
        aria-label="Filter readings"
        className="rounded-xl border border-ink/10 bg-white p-5 shadow-xs"
      >
        <form onSubmit={handleApplyFilters} className="space-y-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter type">
            {[
              { id: 'all', label: 'All dates' },
              { id: 'date', label: 'Single date' },
              { id: 'range', label: 'Date range' },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={filterMode === option.id}
                onClick={() => {
                  setFilterMode(option.id);
                  setFilterError('');
                  if (option.id === 'all') {
                    setPage(1);
                    setAppliedFilters({});
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  filterMode === option.id
                    ? 'bg-secondary text-primary'
                    : 'bg-background text-ink/70 hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {filterMode === 'date' && (
            <div className="max-w-xs">
              <label htmlFor="filter-single-date" className="mb-1.5 block text-xs font-medium text-ink">
                Select date
              </label>
              <input
                id="filter-single-date"
                type="date"
                value={singleDate}
                onChange={(event) => {
                  setSingleDate(event.target.value);
                  setFilterError('');
                }}
                className="block w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>
          )}

          {filterMode === 'range' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:max-w-xl">
              <div>
                <label htmlFor="filter-start-date" className="mb-1.5 block text-xs font-medium text-ink">
                  Start date
                </label>
                <input
                  id="filter-start-date"
                  type="date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setFilterError('');
                  }}
                  className="block w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
              </div>
              <div>
                <label htmlFor="filter-end-date" className="mb-1.5 block text-xs font-medium text-ink">
                  End date
                </label>
                <input
                  id="filter-end-date"
                  type="date"
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setFilterError('');
                  }}
                  className="block w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
              </div>
            </div>
          )}

          {filterError && (
            <p role="alert" className="text-xs font-medium text-accent">
              {filterError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {filterMode !== 'all' && (
              <Button type="submit" size="sm">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                Apply filter
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </Button>
          </div>
        </form>
      </section>

      {loading && <LoadingState message="Loading readings history…" />}

      {!loading && error && (
        <ErrorState message={error} onRetry={() => fetchReadings(appliedFilters, page)} />
      )}

      {!loading && !error && readings.length === 0 && (
        <EmptyState
          title="No readings found"
          description={
            Object.keys(appliedFilters).length > 0
              ? 'No readings match your selected date filter. Try resetting filters or adding a reading.'
              : 'You have not recorded any blood glucose readings yet.'
          }
          action={
            Object.keys(appliedFilters).length > 0 ? (
              <Button variant="outline" size="sm" onClick={handleResetFilters}>
                Reset filters
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setFormState({ open: true, mode: 'create', reading: null })}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add first reading
              </Button>
            )
          }
        />
      )}

      {!loading && !error && readings.length > 0 && (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-ink/10 bg-white shadow-xs md:block">
            <table className="min-w-full divide-y divide-ink/10 text-left text-sm">
              <thead className="bg-background">
                <tr>
                  <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Date
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Slot
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Glucose value
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {readings.map((reading) => (
                  <tr key={reading.id} className="hover:bg-background/60">
                    <td className="whitespace-nowrap px-5 py-3.5 font-medium text-ink">
                      {formatDisplayDate(reading.date)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-ink/80">
                      {getSlotLabel(reading.slot)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-ink tabular-nums">
                      {reading.value}{' '}
                      <span className="text-xs font-normal text-ink/60">mg/dL</span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setFormState({ open: true, mode: 'edit', reading })
                          }
                          aria-label={`Edit ${getSlotLabel(reading.slot)} reading on ${reading.date}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(reading)}
                          aria-label={`Delete ${getSlotLabel(reading.slot)} reading on ${reading.date}`}
                          className="text-accent hover:bg-accent/10 hover:text-accent"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden" aria-label="Readings list">
            {readings.map((reading) => (
              <li
                key={reading.id}
                className="rounded-xl border border-ink/10 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {formatDisplayDate(reading.date)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink/65">
                      {getSlotLabel(reading.slot)}
                    </p>
                  </div>
                  <p className="text-lg font-semibold text-ink tabular-nums">
                    {reading.value}{' '}
                    <span className="text-xs font-normal text-ink/60">mg/dL</span>
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-end gap-2 border-t border-ink/10 pt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFormState({ open: true, mode: 'edit', reading })}
                    aria-label={`Edit ${getSlotLabel(reading.slot)} reading on ${reading.date}`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(reading)}
                    aria-label={`Delete ${getSlotLabel(reading.slot)} reading on ${reading.date}`}
                    className="text-accent hover:bg-accent/10 hover:text-accent"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <nav
              aria-label="Readings pagination"
              className="flex flex-col items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white px-5 py-3.5 shadow-xs sm:flex-row"
            >
              <p className="text-xs text-ink/65">
                Page <span className="font-semibold text-ink">{pagination.page}</span> of{' '}
                <span className="font-semibold text-ink">{totalPages}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= totalPages}
                  onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </nav>
          )}
        </>
      )}

      <ReadingForm
        open={formState.open}
        mode={formState.mode}
        initialReading={formState.reading}
        defaultDate={today}
        onSubmit={handleFormSubmit}
        onClose={() => setFormState({ open: false, mode: 'create', reading: null })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete reading?"
        description={
          deleteTarget
            ? `This will permanently remove your ${getSlotLabel(deleteTarget.slot)} reading (${deleteTarget.value} mg/dL) from ${formatDisplayDate(deleteTarget.date)}.`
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

export default ReadingsPage;
