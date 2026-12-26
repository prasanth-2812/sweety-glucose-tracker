import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/Button';

function NotFoundPage() {
  const { isAuthenticated } = useAuth();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-ink">
      <section className="w-full max-w-md rounded-xl border border-ink/10 bg-white p-8 text-center shadow-xs">
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-ink/65">
          The page you are looking for does not exist or may have been moved.
        </p>
        <Link to={isAuthenticated ? '/dashboard' : '/login'} className="mt-6 inline-block">
          <Button>{isAuthenticated ? 'Back to dashboard' : 'Go to login'}</Button>
        </Link>
      </section>
    </main>
  );
}

export default NotFoundPage;
