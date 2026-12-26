-- One review per completed consultation; complaints are separate private cases.
CREATE TABLE feedback_case (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('review','complaint')),
 owner_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 appointment_id uuid REFERENCES agenda_appointment(id) ON DELETE RESTRICT,
 veterinarian_id uuid REFERENCES auth_user(id) ON DELETE RESTRICT,
 first_name text NOT NULL, title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 body text NOT NULL CHECK(length(body)<=4000), score integer,
 status text NOT NULL DEFAULT 'pending', version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='review' AND appointment_id IS NOT NULL AND veterinarian_id IS NOT NULL AND score IS NOT NULL AND score BETWEEN 1 AND 5 AND length(body)<=2000 AND status IN ('pending','approved','hidden')) OR
       (kind='complaint' AND score IS NULL AND length(body)>=10 AND status IN ('pending','in_review','resolved')))
);
CREATE UNIQUE INDEX feedback_one_review ON feedback_case(appointment_id) WHERE kind='review';
CREATE INDEX feedback_owner ON feedback_case(owner_id,kind,created_at DESC,id);
CREATE INDEX feedback_moderation ON feedback_case(kind,status,created_at DESC,id);
CREATE INDEX feedback_vet ON feedback_case(veterinarian_id,kind,status);
CREATE TABLE feedback_event (
 id uuid PRIMARY KEY, case_id uuid NOT NULL REFERENCES feedback_case(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 version integer NOT NULL CHECK(version>0), status text NOT NULL,
 message text NOT NULL CHECK(length(trim(message)) BETWEEN 1 AND 4000),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(case_id,version)
);
CREATE TABLE feedback_request (
 actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT, key uuid NOT NULL,
 hash text NOT NULL, result jsonb NOT NULL, PRIMARY KEY(actor_id,key)
);
CREATE FUNCTION feedback_guard_case() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a agenda_appointment%ROWTYPE;
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.version<>1 OR NEW.status<>'pending' THEN RAISE EXCEPTION 'invalid initial feedback' USING ERRCODE='23514'; END IF;
  SELECT "firstName" INTO STRICT NEW.first_name FROM auth_user WHERE id=NEW.owner_id AND role='owner' AND active AND "emailVerified";
  IF NEW.appointment_id IS NOT NULL THEN
   SELECT * INTO STRICT a FROM agenda_appointment WHERE id=NEW.appointment_id AND owner_id=NEW.owner_id;
   IF NEW.veterinarian_id IS DISTINCT FROM a.veterinarian_id THEN RAISE EXCEPTION 'invalid feedback assignment' USING ERRCODE='23514'; END IF;
   IF NEW.kind='review' AND NOT EXISTS(SELECT 1 FROM clinical_consultation WHERE appointment_id=a.id AND completed_at IS NOT NULL) THEN RAISE EXCEPTION 'consultation not completed' USING ERRCODE='23514'; END IF;
  ELSIF NEW.veterinarian_id IS NOT NULL THEN RAISE EXCEPTION 'invalid complaint assignment' USING ERRCODE='23514'; END IF;
 ELSE
  IF (to_jsonb(NEW)-'status'-'version') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'version') OR NEW.version<>OLD.version+1 OR NOT EXISTS(SELECT 1 FROM feedback_event WHERE case_id=OLD.id AND version=NEW.version AND status=NEW.status) THEN RAISE EXCEPTION 'feedback history cannot be overwritten' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER feedback_case_guard BEFORE INSERT OR UPDATE ON feedback_case FOR EACH ROW EXECUTE FUNCTION feedback_guard_case();
CREATE FUNCTION feedback_guard_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f feedback_case%ROWTYPE; actor auth_user%ROWTYPE;
BEGIN
 SELECT * INTO STRICT f FROM feedback_case WHERE id=NEW.case_id FOR UPDATE;
 SELECT * INTO STRICT actor FROM auth_user WHERE id=NEW.actor_id AND active AND "emailVerified";
 IF NEW.version=1 THEN
  IF f.version<>1 OR NEW.actor_id<>f.owner_id OR NEW.status<>'pending' OR actor.role<>'owner' THEN RAISE EXCEPTION 'invalid creation event' USING ERRCODE='23514'; END IF;
 ELSE
  IF actor.role<>'administrator' OR NEW.version<>f.version+1 THEN RAISE EXCEPTION 'invalid feedback action' USING ERRCODE='23514'; END IF;
  IF f.kind='review' AND (NEW.status NOT IN ('approved','hidden') OR NEW.status=f.status) THEN RAISE EXCEPTION 'invalid moderation' USING ERRCODE='23514'; END IF;
  IF f.kind='complaint' AND NOT ((f.status='pending' AND NEW.status IN ('pending','in_review')) OR (f.status='in_review' AND NEW.status IN ('in_review','resolved')) OR (f.status='resolved' AND NEW.status='in_review')) THEN RAISE EXCEPTION 'invalid complaint transition' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER feedback_event_guard BEFORE INSERT ON feedback_event FOR EACH ROW EXECUTE FUNCTION feedback_guard_event();
CREATE TRIGGER feedback_event_immutable BEFORE UPDATE ON feedback_event FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER feedback_request_immutable BEFORE UPDATE ON feedback_request FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE FUNCTION feedback_assert_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid; f feedback_case%ROWTYPE;
BEGIN
 IF TG_TABLE_NAME='feedback_case' THEN target:=NEW.id; ELSE target:=NEW.case_id; END IF;
 SELECT * INTO STRICT f FROM feedback_case WHERE id=target;
 IF NOT EXISTS(SELECT 1 FROM feedback_event WHERE case_id=target AND version=f.version AND status=f.status) OR
    (TG_TABLE_NAME='feedback_event' AND NEW.version>f.version) THEN RAISE EXCEPTION 'feedback audit must match current state' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER feedback_case_history AFTER INSERT OR UPDATE ON feedback_case DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION feedback_assert_history();
CREATE CONSTRAINT TRIGGER feedback_event_history AFTER INSERT ON feedback_event DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION feedback_assert_history();
