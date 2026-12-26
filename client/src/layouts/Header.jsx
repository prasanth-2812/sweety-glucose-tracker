import { Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/readings': 'Readings History',
  '/reports': 'Reports',
  '/reminders': 'Reminder Preferences',
  '/doctor': 'Assigned Patients',
};

function Header({ onOpenMobileMenu }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const isDoctor = user?.role === 'doctor';
  const title =
    PAGE_TITLES[pathname] ||
    (pathname.startsWith('/doctor/patients/') ? 'Patient Overview' : 'Sweety');

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-ink/10 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex items-center justify-center rounded-lg border border-ink/15 p-2 text-ink/75 hover:bg-background hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-ink sm:text-lg">{title}</p>
          <p className="hidden text-xs text-ink/55 sm:block">
            Small readings. Better understanding.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {!isDoctor && <NotificationBell />}
        <div className="flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-primary">
          <span className="max-w-[140px] truncate">{user?.name}</span>
        </div>
      </div>
    </header>
  );
}

export default Header;
