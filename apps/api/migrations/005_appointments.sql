-- Single-clinic, one-hour schedule. Catalog entries are academic demonstrations;
-- public demo portraits/names are not staff accounts or institutional prices.
CREATE TABLE agenda_service (
  id uuid PRIMARY KEY, slug text NOT NULL UNIQUE, name text NOT NULL,
  active boolean NOT NULL DEFAULT true, demonstration boolean NOT NULL DEFAULT true,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK(duration_minutes=60)
);
INSERT INTO agenda_service(id,slug,name) VALUES
 ('10000000-0000-4000-8000-000000000001','consulta-general','Consulta general'),
 ('10000000-0000-4000-8000-000000000002','vacunacion','Vacunación'),
 ('10000000-0000-4000-8000-000000000003','desparasitacion','Desparasitación'),
 ('10000000-0000-4000-8000-000000000004','diagnostico-y-examenes','Diagnóstico y exámenes'),
 ('10000000-0000-4000-8000-000000000005','atencion-preventiva','Atención preventiva'),
 ('10000000-0000-4000-8000-000000000006','cuidado-dermatologico','Cuidado dermatológico');
CREATE TABLE agenda_veterinarian (
  user_id uuid PRIMARY KEY REFERENCES auth_user(id) ON DELETE RESTRICT,
  enabled boolean NOT NULL DEFAULT true, demonstration boolean NOT NULL DEFAULT true,
  working_days smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::smallint[],
  breaks jsonb NOT NULL DEFAULT '[{"fromMinute":720,"toMinute":780}]'::jsonb,
  CHECK(working_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]), CHECK(jsonb_typeof(breaks)='array')
);
CREATE TABLE agenda_vet_service (
  veterinarian_id uuid NOT NULL REFERENCES agenda_veterinarian(user_id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES agenda_service(id) ON DELETE RESTRICT,
  PRIMARY KEY(veterinarian_id,service_id)
);
CREATE TABLE agenda_absence (
  id uuid PRIMARY KEY, veterinarian_id uuid NOT NULL REFERENCES agenda_veterinarian(user_id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, reason text NOT NULL,
  CHECK(ends_at>starts_at)
);
CREATE INDEX agenda_absence_vet_start ON agenda_absence(veterinarian_id, starts_at);
CREATE SEQUENCE agenda_code_sequence;
CREATE TABLE agenda_appointment (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE,
  owner_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
  pet_id uuid NOT NULL REFERENCES owner_pet(id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES agenda_service(id) ON DELETE RESTRICT,
  veterinarian_id uuid NOT NULL REFERENCES agenda_veterinarian(user_id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  status text NOT NULL CHECK(status IN ('pending','confirmed','rejected','rescheduling_pending','in_consultation','completed','cancelled','no_show')),
  reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 1000), observations text NOT NULL DEFAULT '' CHECK(length(observations)<=2000),
  urgency text NOT NULL CHECK(urgency IN ('low','normal','high','emergency')),
  resolution_reason text, pending_until timestamptz,
  original_status text CHECK(original_status IN ('pending','confirmed')),
  proposal_start timestamptz, proposal_end timestamptz, proposal_until timestamptz, proposal_reason text,
  version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(ends_at=starts_at+interval '1 hour'),
  CHECK((status='rescheduling_pending') = (proposal_start IS NOT NULL AND proposal_end IS NOT NULL AND proposal_until IS NOT NULL AND proposal_reason IS NOT NULL AND original_status IS NOT NULL)),
  CHECK(proposal_end IS NULL OR proposal_end=proposal_start+interval '1 hour')
);
CREATE INDEX agenda_appointment_owner_date ON agenda_appointment(owner_id,starts_at DESC,id);
CREATE INDEX agenda_appointment_vet_date ON agenda_appointment(veterinarian_id,starts_at DESC,id);
CREATE INDEX agenda_appointment_pending ON agenda_appointment(pending_until) WHERE status IN ('pending','rescheduling_pending');
-- Both original and proposed blocks are represented while a proposal awaits response.
-- Exact-hour starts and exact one-hour duration make these unique constraints a
-- database backstop against ALL overlaps allowed by the domain, without extensions.
CREATE TABLE agenda_reservation (
  appointment_id uuid NOT NULL REFERENCES agenda_appointment(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK(kind IN ('original','proposal')),
  veterinarian_id uuid NOT NULL REFERENCES agenda_veterinarian(user_id) ON DELETE RESTRICT,
  pet_id uuid NOT NULL REFERENCES owner_pet(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  PRIMARY KEY(appointment_id,kind), UNIQUE(veterinarian_id,starts_at), UNIQUE(pet_id,starts_at),
  CHECK(ends_at=starts_at+interval '1 hour'),
  CHECK(EXTRACT(MINUTE FROM starts_at AT TIME ZONE 'America/Managua')=0),
  CHECK(EXTRACT(SECOND FROM starts_at AT TIME ZONE 'America/Managua')=0),
  CHECK(EXTRACT(HOUR FROM starts_at AT TIME ZONE 'America/Managua') BETWEEN 8 AND 16)
);
CREATE TABLE agenda_event (
  id uuid PRIMARY KEY, appointment_id uuid NOT NULL REFERENCES agenda_appointment(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES auth_user(id) ON DELETE RESTRICT,
  action text NOT NULL, message text NOT NULL, version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(appointment_id,version,action)
);
CREATE INDEX agenda_event_appointment ON agenda_event(appointment_id,created_at,id);
CREATE TABLE agenda_request (
  actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT, request_key uuid NOT NULL,
  request_hash text NOT NULL, appointment_id uuid NOT NULL REFERENCES agenda_appointment(id) ON DELETE RESTRICT,
  result jsonb NOT NULL, PRIMARY KEY(actor_id,request_key)
);
CREATE TABLE agenda_mail_outbox (
  event_id uuid PRIMARY KEY REFERENCES agenda_event(id) ON DELETE RESTRICT,
  recipient text NOT NULL, subject text NOT NULL, message text NOT NULL, href text NOT NULL,
  delivered_at timestamptz, attempts integer NOT NULL DEFAULT 0, retry_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agenda_mail_ready ON agenda_mail_outbox(retry_at) WHERE delivered_at IS NULL;
