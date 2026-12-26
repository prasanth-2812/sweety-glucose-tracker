import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Droplet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { registerUser } from '../services/authService';
import { getApiErrorMessage } from '../services/api';
import { getUtf8ByteLength } from '../utils/dateUtils';
import Button from '../components/Button';
import InputField from '../components/InputField';
import StatusNotice from '../components/StatusNotice';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function RegisterPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  function validate() {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      errors.name = 'Please enter your name.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Name must contain at least 2 characters.';
    } else if (trimmedName.length > 100) {
      errors.name = 'Name must not exceed 100 characters.';
    }

    if (!trimmedEmail || trimmedEmail.length > 255 || !EMAIL_FORMAT_REGEX.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Please enter a password.';
    } else if (password.length < 8) {
      errors.password = 'Password must contain at least 8 characters.';
    } else if (getUtf8ByteLength(password) > 72) {
      errors.password = 'Password must not exceed 72 bytes.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setApiError('');
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await registerUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      navigate('/login', {
        replace: true,
        state: {
          registeredMessage: 'Account created successfully. Please log in to continue.',
        },
      });
    } catch (error) {
      const responseErrors = error.response?.data?.errors;
      if (responseErrors && typeof responseErrors === 'object') {
        setFieldErrors(responseErrors);
      }
      setApiError(getApiErrorMessage(error, 'Unable to create account.'));
    } finally {
      setSubmitting(false);
    }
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
          <h2 className="text-lg font-semibold text-ink">Create your account</h2>
          <p className="mt-1 text-sm text-ink/65">
            Track up to four blood glucose readings each day securely.
          </p>

          <StatusNotice variant="error" message={apiError} className="mt-4" />

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <InputField
              id="register-name"
              label="Full name"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              error={fieldErrors.name}
              required
            />

            <InputField
              id="register-email"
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
              id="register-password"
              label="Password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={fieldErrors.password}
              helperText="At least 8 characters (maximum 72 bytes)."
              required
            />

            <InputField
              id="register-confirm-password"
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }}
              error={fieldErrors.confirmPassword}
              required
            />

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              Create account
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-ink/70">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-medium text-primary hover:underline focus:outline-none focus-visible:underline"
            >
              Log in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

export default RegisterPage;
