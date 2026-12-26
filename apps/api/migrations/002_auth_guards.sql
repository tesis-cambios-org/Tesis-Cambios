ALTER TABLE auth_user ADD CONSTRAINT auth_user_role CHECK(role IN ('owner','veterinarian','cashier','administrator'));
ALTER TABLE auth_user ADD CONSTRAINT auth_user_email_normalized CHECK(email=lower(email));
ALTER TABLE auth_user ADD CONSTRAINT auth_user_names_length CHECK(length("firstName") BETWEEN 2 AND 80 AND length("lastName") BETWEEN 2 AND 100);
ALTER TABLE auth_user ADD CONSTRAINT auth_user_terms CHECK(length("termsVersion")>0 AND "termsAcceptedAt" IS NOT NULL);
CREATE UNIQUE INDEX auth_user_email_ci ON auth_user(lower(email));
CREATE INDEX auth_session_user_expiry ON auth_session("userId","expiresAt");
CREATE INDEX auth_verification_expiry ON auth_verification("expiresAt");

CREATE TABLE auth_email_challenge (
  token_hash text PRIMARY KEY CHECK(length(token_hash)=64),
  user_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX auth_email_challenge_user ON auth_email_challenge(user_id);
CREATE INDEX auth_email_challenge_expiry ON auth_email_challenge(expires_at);
CREATE TABLE auth_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES auth_user(id) ON DELETE SET NULL,
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_audit_user_time ON auth_audit(user_id,created_at);
CREATE TABLE auth_request_budget (
  key text PRIMARY KEY,
  attempts integer NOT NULL CHECK(attempts>0),
  expires_at timestamptz NOT NULL
);
CREATE INDEX auth_request_budget_expiry ON auth_request_budget(expires_at);
