CREATE TABLE IF NOT EXISTS handled_messages (
  message_id  TEXT PRIMARY KEY,
  state       TEXT NOT NULL DEFAULT 'started',   -- started, waiting, done, no_answer, not_asked, reported
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
