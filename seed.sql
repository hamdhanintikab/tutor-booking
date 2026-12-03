-- A few made-up requests so the local admin page has something to show.
-- Safe to run more than once.
INSERT OR IGNORE INTO bookings (id, created_at, name, phone, email, level, subject, preferred_date, slot, note) VALUES
  (1, datetime('now', '-3 days'), 'Sachini Fernando', '0771234567', NULL, 'ol', 'maths', date('now', '+4 days'), '1600', 'Grade 11, struggling a bit with geometry.'),
  (2, datetime('now', '-1 days'), 'Kasun Perera', '0712345678', 'kasun.parent@example.com', 'al', 'physics', date('now', '+6 days'), '1900', 'Asking for my son. He is in grade 12, Sinhala medium.'),
  (3, datetime('now', '-2 hours'), 'Aathif Rizwan', '0759876543', NULL, 'al', 'combined_maths', date('now', '+9 days'), '1730', NULL);
