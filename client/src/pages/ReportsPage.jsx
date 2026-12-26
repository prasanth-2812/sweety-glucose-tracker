import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowDown, ArrowUp, Calendar, Hash } from 'lucide-react';
import {
  getDailyReport,
  getMonthlyReport,
  getMonthToDateReport,
} from '../services/reportService';
import { getApiErrorMessage } from '../services/api';
import {
  formatAverage,
  formatGlucose,
  formatPeriod,
  getTodayDateString,
} from '../utils/dateUtils';
import StatCard from '../components/StatCard';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';
import GlucoseTrendChart from '../components/GlucoseTrendChart';

const REPORT_TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'mtd', label: 'Month to date' },
  { id: 'monthly', label: 'Previous month' },
];

function ReportsPage() {
  const today = getTodayDateString();
  const [activeTab, setActiveTab] = useState('daily');
  const [referenceDate, setReferenceDate] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(async (tab, date, signal) => {
    setLoading(true);
    setError('');

    try {
      let data;
      if (tab === 'daily') {
        data = await getDailyReport(date, signal);
      } else if (tab === 'mtd') {
        data = await getMonthToDateReport(date, signal);
      } else {
        data = await getMonthlyReport(date, signal);
      }
      setReport(data);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setError(getApiErrorMessage(err, 'Unable to load report.'));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchReport(activeTab, referenceDate, controller.signal);

    return () => {
      controller.abort();
    };
  }, [activeTab, referenceDate, fetchReport]);

  const summary = report?.summary || {
    highest: null,
    lowest: null,
    average: null,
    count: 0,
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex flex-wrap gap-1 rounded-lg bg-background p-1"
          role="tablist"
          aria-label="Report period"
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
            htmlFor="report-reference-date"
            className="text-xs font-medium text-ink/70 whitespace-nowrap"
          >
            Reference date
          </label>
          <input
            id="report-reference-date"
            type="date"
            max={today}
            value={referenceDate}
            onChange={(event) => {
              if (event.target.value) {
                setReferenceDate(event.target.value);
              }
            }}
            className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </div>
      </section>

      {loading && <LoadingState message="Calculating report…" />}

      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={() => fetchReport(activeTab, referenceDate)}
        />
      )}

      {!loading && !error && report && (
        <>
          <section className="flex items-center gap-2 rounded-xl border border-ink/10 bg-secondary/55 px-5 py-3.5 text-sm text-ink">
            <Calendar className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Report period:{' '}
              <strong className="font-semibold">
                {formatPeriod(report.startDate, report.endDate)}
              </strong>
            </span>
          </section>

          <section
            aria-label="Report summary metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <StatCard
              label="Average"
              value={formatAverage(summary.average)}
              unit="mg/dL"
              hint="Across all individual readings"
              icon={Activity}
            />
            <StatCard
              label="Highest"
              value={formatGlucose(summary.highest)}
              unit="mg/dL"
              icon={ArrowUp}
            />
            <StatCard
              label="Lowest"
              value={formatGlucose(summary.lowest)}
              unit="mg/dL"
              icon={ArrowDown}
            />
            <StatCard
              label="Total readings"
              value={String(summary.count)}
              icon={Hash}
            />
          </section>

          {summary.count === 0 && (
            <EmptyState
              title="No readings recorded for this period."
              description="Try choosing a different reference date or switch to another report view."
            />
          )}

          {activeTab !== 'daily' && summary.count > 0 && Array.isArray(report.dailySeries) && (
            <GlucoseTrendChart
              data={report.dailySeries}
              title={
                activeTab === 'mtd'
                  ? 'Month-to-date daily average trend'
                  : 'Previous month daily average trend'
              }
            />
          )}

          {activeTab === 'daily' && Array.isArray(report.slots) && (
            <section className="rounded-xl border border-ink/10 bg-white shadow-xs">
              <div className="border-b border-ink/10 px-5 py-4">
                <h2 className="text-base font-semibold text-ink">Slot breakdown</h2>
              </div>
              <ul className="divide-y divide-ink/10">
                {report.slots.map(({ slot, label, reading }) => (
                  <li
                    key={slot}
                    className="flex items-center justify-between gap-4 px-5 py-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink">{label}</p>
                      <p className="text-xs text-ink/60">
                        {reading ? 'Recorded' : 'Not recorded'}
                      </p>
                    </div>
                    <p className="text-base font-semibold text-ink tabular-nums">
                      {reading ? (
                        <>
                          {reading.value}{' '}
                          <span className="text-xs font-normal text-ink/60">mg/dL</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default ReportsPage;
