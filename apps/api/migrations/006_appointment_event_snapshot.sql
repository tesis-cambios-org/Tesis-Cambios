-- Preserve the schedule/state at each event without rewriting prior events.
ALTER TABLE agenda_event ADD COLUMN snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;
