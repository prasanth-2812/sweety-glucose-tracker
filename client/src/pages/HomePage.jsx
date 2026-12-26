import { useCallback, useEffect, useState } from 'react';
import { getHealthStatus } from '../services/healthService';

function HomePage() {
  const [status, setStatus] = useState('loading');
  const [serviceName, setServiceName] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const checkConnection = useCallback(async (signal) => {
    setStatus('loading');
    setErrorMessage('');

    try {
      const data = await getHealthStatus(signal);

      if (data?.status === 'ok') {
        setServiceName(data.service || 'sweety-api');
        setStatus('connected');
      } else {
        setStatus('error');
        setErrorMessage('The API responded with an unexpected status.');
      }
    } catch (error) {
      if (error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
        return;
      }

      setStatus('error');
      setErrorMessage(
        'Unable to reach the backend API. Confirm the server is running and VITE_API_BASE_URL is configured correctly.'
      );
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkConnection(controller.signal);

    return () => {
      controller.abort();
    };
  }, [checkConnection]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-ink">
      <section className="w-full max-w-md rounded-xl border border-ink/10 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-secondary"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <path d="M12 3.2c-3.3 4.8-5.8 7.8-5.8 11a5.8 5.8 0 0 0 11.6 0c0-3.2-2.5-6.2-5.8-11Z" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Sweety</h1>
            <p className="text-sm text-ink/70">Blood Glucose Tracker</p>
          </div>
        </div>

        <p className="mb-6 text-sm leading-relaxed text-ink/80">
          Initial application setup is ready. Use the status indicator below to confirm
          connectivity with the backend health-check endpoint.
        </p>

        <div
          className="rounded-lg border border-ink/10 bg-background p-4"
          role="status"
          aria-live="polite"
        >
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink/60">
            Backend API Status
          </p>

          {status === 'loading' && (
            <div className="flex items-center gap-2.5 text-sm font-medium text-ink">
              <span
                className="h-2.5 w-2.5 rounded-full bg-ink/40"
                aria-hidden="true"
              />
              <span>Checking connection…</span>
            </div>
          )}

          {status === 'connected' && (
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-primary">
                <span
                  className="h-2.5 w-2.5 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <span>Connected</span>
              </div>
              <p className="text-xs text-ink/70">
                Service <span className="font-medium text-ink">{serviceName}</span> responded
                with status <span className="font-medium text-ink">ok</span>.
              </p>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
                <span
                  className="h-2.5 w-2.5 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <span>Connection failed</span>
              </div>
              <p className="text-xs leading-relaxed text-ink/75">{errorMessage}</p>
              <button
                type="button"
                onClick={() => checkConnection()}
                className="inline-flex items-center rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-white hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
              >
                Retry connection
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export default HomePage;
