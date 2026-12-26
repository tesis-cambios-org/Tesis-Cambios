-- Internal receipts only. No opening cash, catalogue prices or sales seeded.
CREATE TABLE commerce_session (
 id uuid PRIMARY KEY, cashier_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 opening numeric(10,2) NOT NULL CHECK(opening>=0 AND opening<>'NaN'::numeric),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz,
 counted numeric(10,2) CHECK(counted>=0 AND counted<>'NaN'::numeric),
 expected numeric(14,2), difference numeric(14,2), close_reason text,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 CHECK((closed_at IS NULL AND counted IS NULL AND expected IS NULL AND difference IS NULL AND close_reason IS NULL) OR
       (closed_at IS NOT NULL AND counted IS NOT NULL AND expected IS NOT NULL AND difference=counted-expected AND close_reason IS NOT NULL AND (difference=0 OR length(trim(close_reason))>0)))
);
CREATE UNIQUE INDEX commerce_one_open ON commerce_session(cashier_id) WHERE closed_at IS NULL;
CREATE INDEX commerce_session_date ON commerce_session(opened_at DESC,id);
CREATE TABLE commerce_sale (
 id uuid PRIMARY KEY, code text NOT NULL UNIQUE, intent_id uuid NOT NULL UNIQUE, input_hash text NOT NULL,
 session_id uuid NOT NULL REFERENCES commerce_session(id) ON DELETE RESTRICT,
 cashier_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 appointment_id uuid REFERENCES agenda_appointment(id) ON DELETE RESTRICT,
 owner_id uuid REFERENCES auth_user(id) ON DELETE RESTRICT,
 snapshot jsonb NOT NULL, total numeric(10,2) NOT NULL CHECK(total>=0 AND total<>'NaN'::numeric),
 inventory_operation_id uuid NOT NULL UNIQUE REFERENCES inventory_operation(id) ON DELETE RESTRICT,
 status text NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','void')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX commerce_one_charge ON commerce_sale(appointment_id) WHERE status='paid';
CREATE INDEX commerce_sale_history ON commerce_sale(created_at DESC,id);
CREATE INDEX commerce_sale_owner ON commerce_sale(owner_id,created_at DESC);
CREATE INDEX commerce_sale_session ON commerce_sale(session_id);
CREATE TABLE commerce_line (
 sale_id uuid NOT NULL REFERENCES commerce_sale(id) ON DELETE RESTRICT, position integer NOT NULL,
 kind text NOT NULL CHECK(kind IN ('service','product')), product_id uuid REFERENCES admin_product(id) ON DELETE RESTRICT,
 service_id uuid REFERENCES agenda_service(id) ON DELETE RESTRICT,
 quantity numeric(15,3) NOT NULL CHECK(quantity>0 AND quantity<=1000000),
 price numeric(10,2) NOT NULL CHECK(price>=0 AND price<>'NaN'::numeric),
 amount numeric(10,2) NOT NULL CHECK(amount=round(quantity*price,2)),
 PRIMARY KEY(sale_id,position),
 CHECK((kind='service' AND service_id IS NOT NULL AND product_id IS NULL AND quantity=trunc(quantity)) OR (kind='product' AND product_id IS NOT NULL AND service_id IS NULL))
);
CREATE TABLE commerce_payment (
 sale_id uuid PRIMARY KEY REFERENCES commerce_sale(id) ON DELETE RESTRICT,
 method text NOT NULL CHECK(method IN ('cash','card','transfer')),
 received numeric(10,2) NOT NULL CHECK(received>=0 AND received<>'NaN'::numeric),
 change numeric(10,2) NOT NULL CHECK(change>=0 AND change<>'NaN'::numeric), reference text NOT NULL
);
CREATE TABLE commerce_void (
 sale_id uuid PRIMARY KEY REFERENCES commerce_sale(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE commerce_dispatch (
 request_id uuid NOT NULL REFERENCES clinical_pharmacy_request(id) ON DELETE RESTRICT,
 sale_id uuid PRIMARY KEY REFERENCES commerce_sale(id) ON DELETE RESTRICT,
 outcome text NOT NULL CHECK(outcome IN ('total','partial','none')), reason text NOT NULL
);
CREATE INDEX commerce_dispatch_request ON commerce_dispatch(request_id);
CREATE FUNCTION commerce_freeze_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.closed_at IS NOT NULL OR NEW.closed_at IS NULL OR NEW.version<>OLD.version+1 OR
 ROW(NEW.id,NEW.cashier_id,NEW.opening,NEW.reason,NEW.opened_at) IS DISTINCT FROM ROW(OLD.id,OLD.cashier_id,OLD.opening,OLD.reason,OLD.opened_at) THEN
  RAISE EXCEPTION 'cash session cannot be rewritten' USING ERRCODE='23514';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER commerce_session_guard BEFORE UPDATE ON commerce_session FOR EACH ROW EXECUTE FUNCTION commerce_freeze_session();
CREATE FUNCTION commerce_guard_sale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status<>'paid' OR NEW.status<>'void' OR NOT EXISTS(SELECT 1 FROM commerce_void WHERE sale_id=OLD.id) OR
 (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') THEN
  RAISE EXCEPTION 'sale cannot be rewritten' USING ERRCODE='23514';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER commerce_sale_guard BEFORE UPDATE ON commerce_sale FOR EACH ROW EXECUTE FUNCTION commerce_guard_sale();
CREATE TRIGGER commerce_line_immutable BEFORE UPDATE ON commerce_line FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER commerce_payment_immutable BEFORE UPDATE ON commerce_payment FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER commerce_void_immutable BEFORE UPDATE ON commerce_void FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER commerce_dispatch_immutable BEFORE UPDATE ON commerce_dispatch FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE FUNCTION commerce_guard_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sale commerce_sale%ROWTYPE; session commerce_session%ROWTYPE;
BEGIN
 SELECT * INTO STRICT sale FROM commerce_sale WHERE id=NEW.sale_id;
 SELECT * INTO STRICT session FROM commerce_session WHERE id=sale.session_id FOR UPDATE;
 IF session.closed_at IS NOT NULL OR session.cashier_id<>sale.cashier_id OR NEW.received-NEW.change<>sale.total OR (NEW.method<>'cash' AND (NEW.change<>0 OR NEW.received<>sale.total OR length(trim(NEW.reference))=0)) THEN
  RAISE EXCEPTION 'invalid payment or closed cash session' USING ERRCODE='23514';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER commerce_payment_guard BEFORE INSERT ON commerce_payment FOR EACH ROW EXECUTE FUNCTION commerce_guard_payment();
CREATE FUNCTION commerce_guard_void() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE session commerce_session%ROWTYPE;
BEGIN
 SELECT cs.* INTO STRICT session FROM commerce_session cs JOIN commerce_sale s ON s.session_id=cs.id WHERE s.id=NEW.sale_id FOR UPDATE OF cs;
 IF session.closed_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM auth_user WHERE id=NEW.actor_id AND role='administrator' AND active AND "emailVerified") THEN
  RAISE EXCEPTION 'void requires administrator and open original session' USING ERRCODE='23514';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER commerce_void_guard BEFORE INSERT ON commerce_void FOR EACH ROW EXECUTE FUNCTION commerce_guard_void();
CREATE FUNCTION commerce_check_sale() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sale_id uuid; sale commerce_sale%ROWTYPE; line_total numeric;
BEGIN
 IF TG_TABLE_NAME='commerce_sale' THEN sale_id=NEW.id; ELSE sale_id=NEW.sale_id; END IF;
 SELECT * INTO STRICT sale FROM commerce_sale WHERE id=sale_id;
 SELECT sum(amount) INTO line_total FROM commerce_line WHERE commerce_line.sale_id=sale.id;
 IF line_total IS NULL OR line_total<>sale.total OR NOT EXISTS(SELECT 1 FROM commerce_payment WHERE commerce_payment.sale_id=sale.id) OR
 (sale.status='void')<>EXISTS(SELECT 1 FROM commerce_void WHERE commerce_void.sale_id=sale.id) THEN
  RAISE EXCEPTION 'sale must have matching lines and one payment' USING ERRCODE='23514';
 END IF; RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER commerce_sale_complete AFTER INSERT OR UPDATE ON commerce_sale DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce_check_sale();
CREATE CONSTRAINT TRIGGER commerce_line_complete AFTER INSERT ON commerce_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce_check_sale();
ALTER TABLE inventory_operation DROP CONSTRAINT inventory_operation_kind_check;
ALTER TABLE inventory_operation ADD CHECK(kind IN ('receipt','adjustment','consumption','reversal','lot_status','sale'));
CREATE OR REPLACE FUNCTION inventory_guard_movement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE lot inventory_lot%ROWTYPE; op inventory_operation%ROWTYPE; balance numeric;
BEGIN
 SELECT * INTO STRICT lot FROM inventory_lot WHERE id=NEW.lot_id FOR UPDATE;
 SELECT * INTO STRICT op FROM inventory_operation WHERE id=NEW.operation_id;
 SELECT COALESCE(sum(delta),0) INTO balance FROM inventory_movement WHERE lot_id=NEW.lot_id;
 IF balance+NEW.delta<0 THEN RAISE EXCEPTION 'insufficient inventory' USING ERRCODE='23514'; END IF;
 IF op.kind='lot_status' OR (op.kind='receipt' AND NEW.delta<0) OR (op.kind IN ('consumption','sale') AND NEW.delta>0) THEN
  RAISE EXCEPTION 'invalid movement kind' USING ERRCODE='23514';
 END IF;
 IF op.kind IN ('consumption','sale') AND (lot.blocked OR lot.expires_on<(clock_timestamp() AT TIME ZONE 'America/Managua')::date) THEN
  RAISE EXCEPTION 'lot not usable' USING ERRCODE='23514';
 END IF;
 IF NEW.unit<>lot.unit THEN RAISE EXCEPTION 'unit mismatch' USING ERRCODE='23514'; END IF;
 UPDATE inventory_lot SET version=version+1 WHERE id=lot.id; RETURN NEW;
END $$;
CREATE FUNCTION commerce_no_stock_reversal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind='reversal' AND EXISTS(SELECT 1 FROM inventory_operation WHERE id=NEW.reverses_id AND kind='sale') THEN
  RAISE EXCEPTION 'commercial stock is not returned by payment void' USING ERRCODE='23514';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER commerce_reversal_guard BEFORE INSERT ON inventory_operation FOR EACH ROW EXECUTE FUNCTION commerce_no_stock_reversal();
