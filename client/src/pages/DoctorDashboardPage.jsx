import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listAssignedPatients } from '../services/doctorService';
import { getApiErrorMessage } from '../services/api';
import { formatDisplayDate } from '../utils/dateUtils';
import StatCard from '../components/StatCard';
import LoadingState from '../components/LoadingState';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';

function DoctorDashboardPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [patients, setPatients] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPatients = useCallback(async (query, signal) => {
    setLoading(true);
    setError('');
    try {
      const data = await listAssignedPatients(query, signal);
      setPatients(data.patients || []);
      setCount(data.count || 0);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      setError(getApiErrorMessage(err, 'Unable to load assigned patients.'));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPatients(debouncedSearch, controller.signal);
    return () => controller.abort();
  }, [debouncedSearch, fetchPatients]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Hello, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-ink/65">
            Read-only clinical overview for your assigned patients.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45"
            aria-hidden="true"
          />
          <label htmlFor="doctor-patient-search" className="sr-only">
            Search assigned patients
          </label>
          <input
            id="doctor-patient-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or email…"
            className="block w-full rounded-lg border border-ink/15 bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink/45 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Assigned patients"
          value={String(count)}
          hint={debouncedSearch ? 'Matching current search' : 'Explicitly assigned accounts'}
          icon={Users}
        />
      </section>

      {loading && <LoadingState message="Loading assigned patients…" />}

      {!loading && error && (
        <ErrorState message={error} onRetry={() => fetchPatients(debouncedSearch)} />
      )}

      {!loading && !error && patients.length === 0 && (
        <EmptyState
          title="No assigned patients found"
          description={
            debouncedSearch
              ? 'No assigned patient matches that search query.'
              : 'No patients are currently assigned to your account.'
          }
        />
      )}

      {!loading && !error && patients.length > 0 && (
        <section aria-label="Assigned patient list" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {patients.map((patient) => (
            <article
              key={patient.id}
              className="flex flex-col justify-between rounded-xl border border-ink/10 bg-white p-5 shadow-xs transition-colors hover:border-primary/30"
            >
              <div>
                <h2 className="text-base font-semibold text-ink">{patient.name}</h2>
                <p className="mt-0.5 text-sm text-ink/65">{patient.email}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-background p-3 text-xs">
                  <div>
                    <dt className="text-ink/55">Total readings</dt>
                    <dd className="mt-0.5 font-semibold text-ink tabular-nums">
                      {patient.readingCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55">Latest reading</dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {patient.latestReadingDate
                        ? formatDisplayDate(patient.latestReadingDate)
                        : '—'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 flex justify-end">
                <Link
                  to={`/doctor/patients/${patient.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3.5 py-2 text-xs font-medium text-primary transition-colors hover:bg-secondary/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  View readings &amp; reports
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

export default DoctorDashboardPage;
