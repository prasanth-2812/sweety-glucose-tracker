import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  BellRing,
  ClipboardList,
  Droplet,
  LayoutDashboard,
  LogOut,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const PATIENT_NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/readings', label: 'Readings', icon: ClipboardList },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/reminders', label: 'Reminders', icon: BellRing },
];

const DOCTOR_NAV_ITEMS = [
  { to: '/doctor', label: 'Assigned Patients', icon: Users },
];

function SidebarContent({ onNavigate, onCloseMobile }) {
  const { user, logout } = useAuth();
  const isDoctor = user?.role === 'doctor';
  const navItems = isDoctor ? DOCTOR_NAV_ITEMS : PATIENT_NAV_ITEMS;

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-secondary"
            aria-hidden="true"
          >
            <Droplet className="h-5 w-5 fill-current" />
          </div>
          <div>
            <p className="text-base font-semibold leading-tight text-ink">Sweety</p>
            <p className="text-[11px] text-ink/60">
              {isDoctor ? 'Doctor Portal' : 'Blood Glucose Tracker'}
            </p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-ink/60 hover:bg-ink/5 hover:text-ink lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-4">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isActive
                  ? 'bg-secondary text-primary'
                  : 'text-ink/75 hover:bg-background hover:text-ink'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-ink/10 p-4">
        <div className="mb-3 rounded-lg bg-background px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium text-ink">{user?.name}</p>
            <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
              {isDoctor ? 'Doctor' : 'Patient'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-ink/60">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm font-medium text-ink/80 transition-colors hover:bg-background hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );
}

function Sidebar({ mobileOpen, onCloseMobile }) {
  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-ink/10 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-ink/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-ink/10 shadow-xl">
            <SidebarContent onNavigate={onCloseMobile} onCloseMobile={onCloseMobile} />
          </div>
        </div>
      )}
    </>
  );
}

export default Sidebar;
