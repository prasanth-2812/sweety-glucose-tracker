import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Droplet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../services/api';
import Button from '../components/Button';
import InputField from '../components/InputField';
import StatusNotice from '../components/StatusNotice';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginPage() {
  const { login, isAuthenticated, user, sessionMessage, clearSessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const registrationNotice = location.state?.registeredMessage || '';
  const requestedPath = location.state?.from?.pathname;

  useEffect(() => {
    if (isAuthenticated) {
      const home = user?.role === 'doctor' ? '/doctor' : '/dashboard';
      navigate(home, { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  function validate() {
    const errors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !EMAIL_FORMAT_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Please enter your password.';
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setApiError('');
    clearSessionMessage();

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const data = await login({ email: email.trim().toLowerCase(), password });
      const role = data?.user?.role || 'patient';
      const defaultPath = role === 'doctor' ? '/doctor' : '/dashboard';
      const canUseRequested =
        requestedPath &&
        ((role === 'doctor' && requestedPath.startsWith('/doctor')) ||
          (role !== 'doctor' && !requestedPath.startsWith('/doctor')));
      navigate(canUseRequested ? requestedPath : defaultPath, { replace: true });
    } catch (error) {
      const responseErrors = error.response?.data?.errors;
      if (responseErrors && typeof responseErrors === 'object') {
        setFieldErrors(responseErrors);
      }
      setApiError(getApiErrorMessage(error, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleFillDemo(demoEmail, demoPassword) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setFieldErrors({});
    setApiError('');
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-ink">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-secondary"
            aria-hidden="true"
          >
            <Droplet className="h-6 w-6 fill-current" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink">Sweety</h1>
          <p className="text-sm text-ink/70">Blood Glucose Tracker</p>
          <p className="mt-1 text-xs text-ink/55">Small readings. Better understanding.</p>
        </div>

        <section className="rounded-xl border border-ink/10 bg-white p-6 shadow-xs sm:p-8">
          <h2 className="text-lg font-semibold text-ink">Sign in to your account</h2>
          <p className="mt-1 text-sm text-ink/65">
            Enter your email and password to view your readings.
          </p>

          <div className="mt-4 space-y-3">
            <StatusNotice variant="success" message={registrationNotice} />
            <StatusNotice
              variant="info"
              message={sessionMessage}
              onDismiss={clearSessionMessage}
            />
            <StatusNotice variant="error" message={apiError} />
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <InputField
              id="login-email"
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              error={fieldErrors.email}
              required
            />

            <InputField
              id="login-password"
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={fieldErrors.password}
              required
            />

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              Log in
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-ink/70">
            New to Sweety?{' '}
            <Link
              to="/register"
              className="font-medium text-primary hover:underline focus:outline-none focus-visible:underline"
            >
              Create an account
            </Link>
          </p>
        </section>

        <section
          aria-label="Demonstration account credentials"
          className="space-y-3 rounded-xl border border-ink/10 bg-secondary/60 p-4 text-xs text-ink/80"
        >
          <p className="font-semibold text-primary">Demonstration credentials (local only)</p>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 p-2.5">
            <div>
              <p className="font-medium text-ink">Patient: demo@sweety.example</p>
              <p className="text-ink/65">Password: SweetyDemo@123</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleFillDemo('demo@sweety.example', 'SweetyDemo@123')}
            >
              Use patient
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 p-2.5">
            <div>
              <p className="font-medium text-ink">Doctor: doctor@sweety.example</p>
              <p className="text-ink/65">Password: SweetyDoctor@123</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleFillDemo('doctor@sweety.example', 'SweetyDoctor@123')}
            >
              Use doctor
            </Button>
          </div>
          <p className="text-[11px] text-ink/60">
            Tokens are held in memory only. Refreshing the browser requires signing in again.
          </p>
        </section>
      </div>
    </main>
  );
}

export default LoginPage;
