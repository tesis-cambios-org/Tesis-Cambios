CREATE TABLE clinical_reminder (
  consultation_id uuid NOT NULL, version integer NOT NULL, ordinal integer NOT NULL CHECK(ordinal>=0),
  event_id uuid NOT NULL UNIQUE REFERENCES agenda_event(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(consultation_id,version,ordinal),
  FOREIGN KEY(consultation_id,version) REFERENCES clinical_revision(consultation_id,version) ON DELETE RESTRICT
);
CREATE INDEX clinical_publication_lookup ON clinical_publication(consultation_id,section,version DESC);
