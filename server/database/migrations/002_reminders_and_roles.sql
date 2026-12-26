ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'patient';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_role_valid'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT chk_users_role_valid CHECK (role IN ('patient', 'doctor'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS doctor_patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL,
  patient_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_doctor_patients_doctor_id FOREIGN KEY (doctor_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_doctor_patients_patient_id FOREIGN KEY (patient_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_doctor_patients_not_self CHECK (doctor_id <> patient_id),
  CONSTRAINT uq_doctor_patients_pair UNIQUE (doctor_id, patient_id)
);

CREATE TABLE IF NOT EXISTS reminder_preferences (
  user_id UUID PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  morning_fasting_time VARCHAR(5) NOT NULL DEFAULT '07:30',
  after_breakfast_time VARCHAR(5) NOT NULL DEFAULT '10:00',
  after_lunch_time VARCHAR(5) NOT NULL DEFAULT '14:30',
  after_dinner_time VARCHAR(5) NOT NULL DEFAULT '21:00',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_reminder_preferences_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_reminder_morning_time CHECK (morning_fasting_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT chk_reminder_breakfast_time CHECK (after_breakfast_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT chk_reminder_lunch_time CHECK (after_lunch_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT chk_reminder_dinner_time CHECK (after_dinner_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  slot VARCHAR(30) NOT NULL,
  notification_date DATE NOT NULL,
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_notifications_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_notifications_slot_valid CHECK (
    slot IN ('morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner')
  ),
  CONSTRAINT uq_notifications_user_date_slot UNIQUE (user_id, notification_date, slot)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_doctor_patients_patient_id
  ON doctor_patients (patient_id);
