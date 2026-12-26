-- No institutional content seeded; drafts and explicit publication are distinct.
CREATE TABLE public_content (
 key text PRIMARY KEY CHECK(key IN ('home','about','contact')), id uuid NOT NULL UNIQUE,
 version integer NOT NULL CHECK(version>0), draft jsonb NOT NULL,
 published jsonb, published_version integer,
 CHECK(draft->>'key'=key), CHECK(published IS NULL OR published->>'key'=key),
 CHECK((published IS NULL)=(published_version IS NULL)),
 CHECK(published_version IS NULL OR published_version<=version)
);
