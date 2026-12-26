import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  GLUCOSE_MAX_VALUE,
  GLUCOSE_MIN_VALUE,
  READING_SLOTS,
} from '../constants/readingSlots';
import { getTodayDateString } from '../utils/dateUtils';
import { getApiErrorMessage } from '../services/api';
import Button from './Button';
import InputField from './InputField';
import StatusNotice from './StatusNotice';

function validateForm({ date, slot, value }) {
  const errors = {};
  const today = getTodayDateString();

  if (!date) {
    errors.date = 'Please select a date.';
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.date = 'Please enter a valid date.';
  } else if (date > today) {
    errors.date = 'Date cannot be in the future.';
  }

  if (!slot) {
    errors.slot = 'Please select a time slot.';
  } else if (!READING_SLOTS.some((item) => item.value === slot)) {
    errors.slot = 'Please select a valid time slot.';
  }

  const trimmedValue = String(value ?? '').trim();
  if (trimmedValue === '') {
    errors.value = 'Please enter a glucose value.';
  } else if (!/^-?\d+$/.test(trimmedValue)) {
    errors.value = `Value must be between ${GLUCOSE_MIN_VALUE} and ${GLUCOSE_MAX_VALUE} mg/dl.`;
  } else {
    const numericValue = Number(trimmedValue);
    if (
      !Number.isInteger(numericValue) ||
      numericValue < GLUCOSE_MIN_VALUE ||
      numericValue > GLUCOSE_MAX_VALUE
    ) {
      errors.value = `Value must be between ${GLUCOSE_MIN_VALUE} and ${GLUCOSE_MAX_VALUE} mg/dl.`;
    }
  }

  return errors;
}

function ReadingForm({
  open,
  mode = 'create',
  initialReading = null,
  defaultDate,
  defaultSlot = 'morning_fasting',
  onSubmit,
  onClose,
}) {
  const today = getTodayDateString();
  const [date, setDate] = useState(defaultDate || today);
  const [slot, setSlot] = useState(defaultSlot);
  const [value, setValue] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [saving, setSaving] = useState(false);

  const dateInputRef = useRef(null);
  const isEditing = mode === 'edit';

  useEffect(() => {
    if (!open) return;

    if (isEditing && initialReading) {
      setDate(initialReading.date);
      setSlot(initialReading.slot);
      setValue(String(initialReading.value));
    } else {
      setDate(defaultDate || today);
      setSlot(defaultSlot || 'morning_fasting');
      setValue('');
    }
    setFieldErrors({});
    setApiError('');
    setSaving(false);

    // Focus the glucose input when editing/adding from a pre-filled slot.
    requestAnimationFrame(() => {
      const target = document.getElementById('reading-value');
      target?.focus();
    });
  }, [open, isEditing, initialReading, defaultDate, defaultSlot, today]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    setApiError('');
    const errors = validateForm({ date, slot, value });
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        date,
        slot,
        value: Number(String(value).trim()),
      });
    } catch (error) {
      const responseErrors = error.response?.data?.errors;
      if (responseErrors && typeof responseErrors === 'object') {
        setFieldErrors(responseErrors);
      }
      setApiError(getApiErrorMessage(error, 'Unable to save reading.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reading-form-title"
        className="w-full max-w-md rounded-xl border border-ink/10 bg-white p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="reading-form-title" className="text-lg font-semibold text-ink">
              {isEditing ? 'Edit reading' : 'Add reading'}
            </h2>
            <p className="mt-0.5 text-xs text-ink/60">
              Record a whole-number glucose value between {GLUCOSE_MIN_VALUE} and{' '}
              {GLUCOSE_MAX_VALUE} mg/dL.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close form"
            className="rounded p-1 text-ink/55 hover:bg-ink/5 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <StatusNotice variant="error" message={apiError} />

          <InputField
            ref={dateInputRef}
            id="reading-date"
            label="Reading date"
            type="date"
            max={today}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setFieldErrors((prev) => ({ ...prev, date: undefined }));
            }}
            error={fieldErrors.date}
            required
          />

          <div>
            <label htmlFor="reading-slot" className="mb-1.5 block text-sm font-medium text-ink">
              Time slot
              <span className="ml-0.5 text-accent" aria-hidden="true">*</span>
            </label>
            <select
              id="reading-slot"
              value={slot}
              onChange={(event) => {
                setSlot(event.target.value);
                setFieldErrors((prev) => ({ ...prev, slot: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.slot)}
              className={`block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-ink transition-colors focus:outline-none focus:ring-2 focus:ring-primary/25 ${
                fieldErrors.slot
                  ? 'border-accent focus:border-accent focus:ring-accent/25'
                  : 'border-ink/15 focus:border-primary'
              }`}
            >
              {READING_SLOTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            {fieldErrors.slot && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-accent">
                {fieldErrors.slot}
              </p>
            )}
          </div>

          <InputField
            id="reading-value"
            label="Glucose value (mg/dL)"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 112"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setFieldErrors((prev) => ({ ...prev, value: undefined }));
            }}
            error={fieldErrors.value}
            helperText="Whole number from 40 to 600 mg/dL."
            required
          />

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {isEditing ? 'Save changes' : 'Save reading'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ReadingForm;
