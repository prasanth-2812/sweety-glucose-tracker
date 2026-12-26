import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Hash,
} from 'lucide-react';
import {
  getAssignedPatient,
  getPatientReadings,
  getPatientReport,
} from '../services/doctorService';
import { getSlotLabel } from '../constants/readingSlots';
import { getApiErrorMessage } from '../services/api';
import {
  formatAverage,
  formatDisplayDate,
  formatGlucose,
  formatPeriod,
  getTodayDateString,
} from '../utils/dateUtils';
import Button from '../components/Button';
import StatCard from '../components/StatCard';
import GlucoseTrendChart from '../components/GlucoseTrendChart';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';

const REPORT_TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'mtd', label: 'Month to date' },
  { id: 'monthly', label: 'Previous month' },
];

const PAGE_SIZE = 10;

function DoctorPatientPage() {
  const { patientId } = useParams();
  const today = getTodayDateString();

  const [patient, setPatient] = useState(null);
  const [patientLoading, setPatientLoading] = useState(true);
  const [patientError, setPatientError] = useState('');

  const [activeTab, setActiveTab] = useState('mtd');
  const [referenceDate, setReferenceDate] = useState('2026-12-24');
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState('');

  const [readings, setReadings] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, totalCount: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [readingsLoading, setReadingsLoading] = useState(true);

  const loadPatient = useCallback(async (signal) => {
    setPatientLoading(true);
    setPatientError('');
    try {
      const data = await getAssignedPatient(patientId, signal);
      setPatient(data.patient);
      if (data.patient?.latestReadingDate) {
        setReferenceDate(data.patient.latestReadingDate);
      } else {
        setReferenceDate(today);
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setPatientError(getApiErrorMessage(err, 'Unable to load patient details.'));
    } finally {
      if (!signal?.aborted) {
        setPatientLoading(false);
      }
    }
  }, [patientId, today]);

  useEffect(() => {
    const controller = new AbortController();
    loadPatient(controller.signal);
    return () => controller.abort();
  }, [loadPatient]);

  useEffect(() => {
    if (!patient) return undefined;
    const controller = new AbortController();
    setReportLoading(true);
    setReportError('');

    getPatientReport(patientId, activeTab, referenceDate, controller.signal)
      .then((data) => setReport(data))
      .catch((err) => {
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setReportError(getApiErrorMessage(err, 'Unable to load patient report.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setReportLoading(false);
        }
      });

    return () => controller.abort();
  }, [patient, patientId, activeTab, referenceDate]);

  useEffect(() => {
    if (!patient) return undefined;
    const controller = new AbortController();
    setReadingsLoading(true);

    getPatientReadings(patientId, { page, limit: PAGE_SIZE }, controller.signal)
      .then((data) => {
        setReadings(data.readings || []);
        setPagination(
          data.pagination || {
            page: 1,
            limit: PAGE_SIZE,
            totalCount: data.count || 0,
            totalPages: data.count ? 1 : 0,
          }
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setReadings([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setReadingsLoading(false);
        }
      });

    return () => controller.abort();
  }, [patient, patientId, page]);

  if (patientLoading) {
    return <LoadingState message="Loading patient details…" />;
  }

  if (patientError) {
    return (
      <div className="space-y-4">
        <Link
          to="/doctor"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to assigned patients
        </Link>
        <ErrorState message={patientError} onRetry={() => loadPatient()} />
      </div>
    );
  }

  const summary = report?.summary || { highest: null, lowest: null, average: null, count: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/doctor"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to assigned patients
          </Link>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            {patient.name}
          </h1>
          <p className="text-sm text-ink/65">
            {patient.email} · Read-only patient view
          </p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full bg-secondary px-3 py-1 text-xs font-medium text-primary">
          Read-only access
        </span>
      </div>

      <section className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg bg-background p-1"
          role="tablist"
          aria-label="Patient report period"
        >
          {REPORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-sm ${
                activeTab === tab.id
                  ? 'bg-white text-primary shadow-xs'
                  : 'text-ink/70 hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="doctor-reference-date"
            className="whitespace-nowrap text-xs font-medium text-ink/70"
          >
            Reference date
          </label>
          <input
            id="doctor-reference-date"
            type="date"
            max={today}
            value={referenceDate}
            onChange={(event) => {
              if (event.target.value) setReferenceDate(event.target.value);
            }}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </div>
      </section>

      {reportLoading && <LoadingState message="Loading patient report…" />}
      {!reportLoading && reportError && <ErrorState message={reportError} />}

      {!reportLoading && !reportError && report && (
        <>
          <div className="flex items-center gap-2 rounded-xl border border-ink/10 bg-secondary/55 px-5 py-3 text-sm text-ink">
            <Calendar className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Report period:{' '}
              <strong className="font-semibold">
                {formatPeriod(report.startDate, report.endDate)}
              </strong>
            </span>
          </div>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Average" value={formatAverage(summary.average)} unit="mg/dL" icon={Activity} />
            <StatCard label="Highest" value={formatGlucose(summary.highest)} unit="mg/dL" icon={ArrowUp} />
            <StatCard label="Lowest" value={formatGlucose(summary.lowest)} unit="mg/dL" icon={ArrowDown} />
            <StatCard label="Total readings" value={String(summary.count)} icon={Hash} />
          </section>

          {summary.count === 0 && (
            <EmptyState title="No readings recorded for this period." />
          )}

          {activeTab !== 'daily' && summary.count > 0 && Array.isArray(report.dailySeries) && (
            <GlucoseTrendChart
              data={report.dailySeries}
              title={
                activeTab === 'mtd'
                  ? `${patient.name} — Month-to-date trend`
                  : `${patient.name} — Previous month trend`
              }
            />
          )}
        </>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Reading history (read-only)</h2>
        {readingsLoading ? (
          <LoadingState message="Loading readings…" />
        ) : readings.length === 0 ? (
          <EmptyState title="No readings recorded for this patient." />
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white shadow-xs">
              <table className="min-w-full divide-y divide-ink/10 text-left text-sm">
                <thead className="bg-background">
                  <tr>
                    <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink/60">Date</th>
                    <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink/60">Slot</th>
                    <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink/60">Glucose value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/10">
                  {readings.map((reading) => (
                    <tr key={reading.id}>
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-ink">
                        {formatDisplayDate(reading.date)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-ink/80">
                        {getSlotLabel(reading.slot)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-semibold text-ink tabular-nums">
                        {reading.value}{' '}
                        <span className="text-xs font-normal text-ink/60">mg/dL</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-ink/10 bg-white px-5 py-3 text-xs shadow-xs">
                <span className="text-ink/65">
                  Page <strong className="text-ink">{pagination.page}</strong> of{' '}
                  <strong className="text-ink">{pagination.totalPages}</strong> ({pagination.totalCount} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default DoctorPatientPage;
