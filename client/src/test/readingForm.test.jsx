import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import ReadingForm from '../components/ReadingForm';

describe('ReadingForm validation and submission', () => {
  it('shows required field error when glucose value is empty', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ReadingForm
        open
        mode="create"
        defaultDate="2026-12-20"
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects values outside 40-600 and decimal values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ReadingForm
        open
        mode="create"
        defaultDate="2026-12-20"
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />
    );

    const valueInput = screen.getByLabelText(/glucose value/i);

    await user.type(valueInput, '39');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    await user.clear(valueInput);
    await user.type(valueInput, '601');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    await user.clear(valueInput);
    await user.type(valueInput, '112.5');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects future dates', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ReadingForm
        open
        mode="create"
        defaultDate="2026-12-20"
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />
    );

    const dateInput = screen.getByLabelText(/reading date/i);
    fireEvent.change(dateInput, { target: { value: '2099-01-01' } });
    await user.type(screen.getByLabelText(/glucose value/i), '110');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));

    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('displays duplicate-slot API error and preserves entered values', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSubmit = vi.fn().mockRejectedValueOnce({
      response: {
        status: 409,
        data: { error: 'You already have an After lunch reading for this date.' },
      },
    });

    render(
      <ReadingForm
        open
        mode="create"
        defaultDate="2026-12-20"
        defaultSlot="after_lunch"
        onSubmit={onSubmit}
        onClose={onClose}
      />
    );

    const valueInput = screen.getByLabelText(/glucose value/i);
    await user.type(valueInput, '135');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));

    await waitFor(() => {
      expect(
        screen.getByText('You already have an After lunch reading for this date.')
      ).toBeInTheDocument();
    });
    expect(valueInput).toHaveValue('135');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('submits glucose value as a JSON number', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValueOnce(undefined);

    render(
      <ReadingForm
        open
        mode="create"
        defaultDate="2026-12-20"
        defaultSlot="morning_fasting"
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />
    );

    await user.type(screen.getByLabelText(/glucose value/i), '112');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        date: '2026-12-20',
        slot: 'morning_fasting',
        value: 112,
      });
    });
  });
});
