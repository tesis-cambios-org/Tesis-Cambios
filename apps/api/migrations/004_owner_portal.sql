ALTER TABLE auth_user ADD COLUMN "profileVersion" integer NOT NULL DEFAULT 1 CHECK ("profileVersion">0);
CREATE TABLE owner_pet (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
 species text NOT NULL CHECK(species IN ('dog','cat','rabbit','bird','hamster','guinea_pig','tortoise','other')),
 species_other text NOT NULL DEFAULT '', breed text NOT NULL DEFAULT '', sex text NOT NULL CHECK(sex IN ('female','male','unknown')),
 birth_date date, approximate_age_months integer CHECK(approximate_age_months BETWEEN 0 AND 1200), age_as_of date,
 color text NOT NULL DEFAULT '', markings text NOT NULL DEFAULT '', allergies text NOT NULL DEFAULT '',
 sterilized text NOT NULL CHECK(sterilized IN ('yes','no','unknown')), observations text NOT NULL DEFAULT '',
 active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 photo bytea CHECK(octet_length(photo)<=1048576),
 request_key uuid NOT NULL, request_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((birth_date IS NOT NULL AND approximate_age_months IS NULL AND age_as_of IS NULL) OR (birth_date IS NULL AND approximate_age_months IS NOT NULL AND age_as_of IS NOT NULL)),
 CHECK(species<>'other' OR length(species_other)>0),
 CHECK(length(species_other)<=60 AND length(breed)<=80 AND length(color)<=100 AND length(markings)<=500 AND length(allergies)<=1500 AND length(observations)<=2000),
 UNIQUE(owner_id,request_key)
);
CREATE INDEX owner_pet_list ON owner_pet(owner_id,active,created_at DESC,id DESC);
CREATE TABLE owner_notification (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 title text NOT NULL, message text NOT NULL, href text NOT NULL, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX owner_notification_list ON owner_notification(owner_id,created_at DESC,id DESC);
CREATE INDEX owner_notification_unread ON owner_notification(owner_id) WHERE read_at IS NULL;
CREATE TABLE owner_audit (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 entity_type text NOT NULL, entity_id uuid NOT NULL, action text NOT NULL,
 before_data jsonb, after_data jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX owner_audit_owner ON owner_audit(owner_id,created_at DESC);
