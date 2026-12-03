-- Booking requests from the form.
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  level TEXT NOT NULL,
  subject TEXT NOT NULL,
  preferred_date TEXT NOT NULL,
  slot TEXT NOT NULL,
  note TEXT
);

CREATE INDEX bookings_created_at ON bookings (created_at);

-- Request counts per hashed IP per hour. Old rows are cleared as new ones come in.
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  hour INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE INDEX rate_limits_hour ON rate_limits (hour);
