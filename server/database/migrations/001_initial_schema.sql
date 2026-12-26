CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_users_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT chk_users_email_normalized CHECK (email = lower(btrim(email)) AND email <> ''),
  CONSTRAINT uq_users_email UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  reading_date DATE NOT NULL,
  slot VARCHAR(30) NOT NULL,
  value INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_readings_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_readings_slot_valid CHECK (
    slot IN ('morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner')
  ),
  CONSTRAINT chk_readings_value_range CHECK (value BETWEEN 40 AND 600),
  -- Also backs per-user date lookups and the user_id FK prefix without redundant indexes.
  CONSTRAINT uq_readings_user_date_slot UNIQUE (user_id, reading_date, slot)
);

COMMENT ON COLUMN readings.updated_at IS
  'Must be explicitly refreshed to NOW() by application code whenever a reading is updated.';
