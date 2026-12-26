import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import ConfirmDialog from '../components/ConfirmDialog';
import ReportsPage from '../pages/ReportsPage';
import * as reportService from '../services/reportService';

vi.mock('../services/reportService', () => ({
  getDailyReport: vi.fn(),
  getMonthToDateReport: vi.fn(),
  getMonthlyReport: vi.fn(),
}));

describe('Reports empty state and ConfirmDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders friendly empty state and em dashes when a report has no readings', async () => {
    reportService.getDailyReport.mockResolvedValueOnce({
      date: '2026-12-20',
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      summary: { highest: null, lowest: null, average: null, count: 0 },
      slots: [
        { slot: 'morning_fasting', label: 'Morning (fasting)', reading: null },
        { slot: 'after_breakfast', label: 'After breakfast', reading: null },
        { slot: 'after_lunch', label: 'After lunch', reading: null },
        { slot: 'after_dinner', label: 'After dinner', reading: null },
      ],
    });

    render(<ReportsPage />);

    await waitFor(() => {
      expect(screen.getByText('No readings recorded for this period.')).toBeInTheDocument();
    });
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('invokes cancel and confirm callbacks on delete confirmation dialog', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Delete reading?"
        description="This will permanently remove your reading."
        confirmLabel="Delete reading"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Delete reading' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
