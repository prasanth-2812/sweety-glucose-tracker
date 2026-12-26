import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import NotificationBell from '../components/NotificationBell';
import DoctorDashboardPage from '../pages/DoctorDashboardPage';
import { AuthProvider } from '../context/AuthContext';
import * as reminderService from '../services/reminderService';
import * as doctorService from '../services/doctorService';

vi.mock('../services/reminderService', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  getReminderPreferences: vi.fn(),
  saveReminderPreferences: vi.fn(),
}));

vi.mock('../services/doctorService', () => ({
  listAssignedPatients: vi.fn(),
  getAssignedPatient: vi.fn(),
  getPatientReadings: vi.fn(),
  getPatientReport: vi.fn(),
}));

describe('NotificationBell and DoctorDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays unread badge, opens notifications, and marks all as read', async () => {
    const user = userEvent.setup();
    reminderService.listNotifications.mockResolvedValue({
      unreadCount: 2,
      notifications: [
        {
          id: 'n1',
          slot: 'morning_fasting',
          date: '2026-12-26',
          title: 'Morning (fasting) reading reminder',
          message: 'Log your morning reading.',
          isRead: false,
        },
        {
          id: 'n2',
          slot: 'after_dinner',
          date: '2026-12-26',
          title: 'After dinner reading reminder',
          message: 'Log your dinner reading.',
          isRead: false,
        },
      ],
    });
    reminderService.markAllNotificationsRead.mockResolvedValueOnce({ updatedCount: 2 });

    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    const bell = await screen.findByRole('button', { name: /notifications, 2 unread/i });
    await user.click(bell);

    expect(await screen.findByText('Morning (fasting) reading reminder')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /mark all read/i }));

    await waitFor(() => {
      expect(reminderService.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    });
  });

  it('renders assigned patients on DoctorDashboardPage', async () => {
    doctorService.listAssignedPatients.mockResolvedValueOnce({
      count: 1,
      patients: [
        {
          id: 'p1',
          name: 'Sweety Demo',
          email: 'demo@sweety.example',
          readingCount: 155,
          latestReadingDate: '2026-12-24',
        },
      ],
    });

    render(
      <AuthProvider>
        <MemoryRouter>
          <DoctorDashboardPage />
        </MemoryRouter>
      </AuthProvider>
    );

    expect(await screen.findByText('Sweety Demo')).toBeInTheDocument();
    expect(screen.getByText('155')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view readings & reports/i })).toHaveAttribute(
      'href',
      '/doctor/patients/p1'
    );
  });
});
