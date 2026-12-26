-- Clinical records, prescriptions and dispatch requests do not move inventory.
CREATE TABLE clinical_diagnosis_catalog (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL,
  active boolean NOT NULL DEFAULT true, demonstration boolean NOT NULL DEFAULT true
);
INSERT INTO clinical_diagnosis_catalog(id,code,name) VALUES
('20000000-0000-4000-8000-000000000001','LOCAL-PREV','Evaluación preventiva'),
('20000000-0000-4000-8000-000000000002','LOCAL-EST','Diagnóstico en estudio'),
('20000000-0000-4000-8000-000000000003','LOCAL-OTRO','Otro diagnóstico especificado');
CREATE TABLE clinical_consultation (
  id uuid PRIMARY KEY, appointment_id uuid NOT NULL UNIQUE REFERENCES agenda_appointment(id) ON DELETE RESTRICT,
  pet_id uuid NOT NULL REFERENCES owner_pet(id) ON DELETE RESTRICT,
  veterinarian_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  content jsonb NOT NULL CHECK(jsonb_typeof(content)='object'),
  started_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
  CHECK(completed_at IS NULL OR completed_at>=started_at)
);
CREATE INDEX clinical_consultation_patient ON clinical_consultation(pet_id,started_at DESC);
CREATE INDEX clinical_consultation_vet ON clinical_consultation(veterinarian_id,completed_at);
CREATE TABLE clinical_revision (
  consultation_id uuid NOT NULL REFERENCES clinical_consultation(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK(version>0), actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
  content jsonb NOT NULL CHECK(jsonb_typeof(content)='object'), reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(consultation_id,version)
);
CREATE FUNCTION clinical_revision_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Clinical revisions cannot be overwritten'; END $$;
CREATE TRIGGER clinical_revision_no_update BEFORE UPDATE ON clinical_revision FOR EACH ROW EXECUTE FUNCTION clinical_revision_immutable();
CREATE TABLE clinical_publication (
  id uuid PRIMARY KEY, consultation_id uuid NOT NULL, version integer NOT NULL,
  section text NOT NULL CHECK(section IN ('history','prescriptions','vaccines','exams')),
  responsible_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
  content jsonb NOT NULL CHECK(jsonb_typeof(content)='object' AND NOT content ? 'internalNotes'),
  published_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(consultation_id,version) REFERENCES clinical_revision(consultation_id,version) ON DELETE RESTRICT,
  UNIQUE(consultation_id,version,section)
);
CREATE TABLE clinical_exam_request (
  id uuid PRIMARY KEY, consultation_id uuid NOT NULL REFERENCES clinical_consultation(id) ON DELETE RESTRICT,
  ordinal integer NOT NULL CHECK(ordinal>=0), type text NOT NULL, observations text NOT NULL,
  UNIQUE(consultation_id,ordinal)
);
CREATE TABLE clinical_exam_result (
  id uuid PRIMARY KEY, exam_request_id uuid NOT NULL REFERENCES clinical_exam_request(id) ON DELETE RESTRICT,
  responsible_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
  performed_on date NOT NULL, observations text NOT NULL, filename text NOT NULL,
  content_type text NOT NULL CHECK(content_type IN ('application/pdf','image/webp')),
  data bytea NOT NULL CHECK(octet_length(data) BETWEEN 1 AND 5242880),
  published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX clinical_result_request ON clinical_exam_result(exam_request_id);
CREATE TABLE clinical_pharmacy_request (
  id uuid PRIMARY KEY, consultation_id uuid NOT NULL, version integer NOT NULL,
  responsible_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
  prescription jsonb NOT NULL CHECK(jsonb_typeof(prescription)='array' AND jsonb_array_length(prescription)>0),
  status text NOT NULL DEFAULT 'pending' CHECK(status='pending'), created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(consultation_id,version) REFERENCES clinical_revision(consultation_id,version) ON DELETE RESTRICT,
  UNIQUE(consultation_id,version)
);
CREATE TABLE clinical_request (
  actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT, key uuid NOT NULL,
  hash text NOT NULL, result jsonb NOT NULL, PRIMARY KEY(actor_id,key)
);
