-- Exact quantities in the explicit base unit. No opening stock or prices seeded.
CREATE TABLE inventory_lot (
 id uuid PRIMARY KEY, product_id uuid NOT NULL REFERENCES admin_product(id) ON DELETE RESTRICT,
 code text NOT NULL CHECK(length(code) BETWEEN 1 AND 120), expires_on date,
 unit text NOT NULL, perishable boolean NOT NULL, blocked boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 CHECK(NOT perishable OR expires_on IS NOT NULL),
 CHECK(expires_on IS NULL OR expires_on BETWEEN DATE '1000-01-01' AND DATE '9998-12-31')
);
CREATE UNIQUE INDEX inventory_lot_code ON inventory_lot(product_id,lower(code));
CREATE INDEX inventory_lot_fefo ON inventory_lot(product_id,expires_on,created_at,id);
CREATE TABLE inventory_consumption (
 id uuid PRIMARY KEY, consultation_id uuid NOT NULL REFERENCES clinical_consultation(id) ON DELETE RESTRICT,
 veterinarian_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 reason text NOT NULL, lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines) BETWEEN 1 AND 30),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_consumption_vet ON inventory_consumption(veterinarian_id,created_at DESC,id);
CREATE INDEX inventory_consumption_consultation ON inventory_consumption(consultation_id);
CREATE TABLE inventory_operation (
 id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('receipt','adjustment','consumption','reversal','lot_status')),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500), details jsonb NOT NULL DEFAULT '{}'::jsonb,
 consumption_id uuid UNIQUE REFERENCES inventory_consumption(id) ON DELETE RESTRICT,
 reverses_id uuid UNIQUE REFERENCES inventory_operation(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='consumption')=(consumption_id IS NOT NULL)),
 CHECK((kind='reversal')=(reverses_id IS NOT NULL)), CHECK(reverses_id IS NULL OR reverses_id<>id)
);
CREATE INDEX inventory_operation_date ON inventory_operation(created_at DESC,id);
CREATE INDEX inventory_operation_actor ON inventory_operation(actor_id);
CREATE TABLE inventory_movement (
 id uuid PRIMARY KEY, operation_id uuid NOT NULL REFERENCES inventory_operation(id) ON DELETE RESTRICT,
 lot_id uuid NOT NULL REFERENCES inventory_lot(id) ON DELETE RESTRICT,
 delta numeric(15,3) NOT NULL CHECK(delta<>0 AND delta<>'NaN'::numeric),
 product_code text NOT NULL, product_name text NOT NULL, unit text NOT NULL,
 UNIQUE(operation_id,lot_id)
);
CREATE INDEX inventory_movement_lot ON inventory_movement(lot_id);
CREATE TABLE inventory_request (
 actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT, key uuid NOT NULL,
 hash text NOT NULL, result jsonb NOT NULL, PRIMARY KEY(actor_id,key)
);
CREATE FUNCTION inventory_guard_movement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE lot inventory_lot%ROWTYPE; op inventory_operation%ROWTYPE; balance numeric;
BEGIN
 SELECT * INTO STRICT lot FROM inventory_lot WHERE id=NEW.lot_id FOR UPDATE;
 SELECT * INTO STRICT op FROM inventory_operation WHERE id=NEW.operation_id;
 SELECT COALESCE(sum(delta),0) INTO balance FROM inventory_movement WHERE lot_id=NEW.lot_id;
 IF balance+NEW.delta<0 THEN RAISE EXCEPTION 'insufficient inventory' USING ERRCODE='23514'; END IF;
 IF op.kind='lot_status' OR (op.kind='receipt' AND NEW.delta<0) OR (op.kind='consumption' AND NEW.delta>0) THEN
  RAISE EXCEPTION 'invalid movement kind' USING ERRCODE='23514';
 END IF;
 IF op.kind='consumption' AND (lot.blocked OR lot.expires_on<(clock_timestamp() AT TIME ZONE 'America/Managua')::date) THEN
  RAISE EXCEPTION 'lot not usable' USING ERRCODE='23514';
 END IF;
 IF NEW.unit<>lot.unit THEN RAISE EXCEPTION 'unit mismatch' USING ERRCODE='23514'; END IF;
 UPDATE inventory_lot SET version=version+1 WHERE id=lot.id;
 RETURN NEW;
END $$;
CREATE TRIGGER inventory_movement_guard BEFORE INSERT ON inventory_movement FOR EACH ROW EXECUTE FUNCTION inventory_guard_movement();
CREATE FUNCTION inventory_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'inventory history is immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER inventory_operation_immutable BEFORE UPDATE ON inventory_operation FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER inventory_movement_immutable BEFORE UPDATE ON inventory_movement FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE FUNCTION inventory_guard_lot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.product_id,NEW.code,NEW.expires_on,NEW.unit,NEW.perishable,NEW.created_at,NEW.created_by)
 IS DISTINCT FROM ROW(OLD.product_id,OLD.code,OLD.expires_on,OLD.unit,OLD.perishable,OLD.created_at,OLD.created_by) THEN
  RAISE EXCEPTION 'lot metadata is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER inventory_lot_guard BEFORE UPDATE ON inventory_lot FOR EACH ROW EXECUTE FUNCTION inventory_guard_lot();
CREATE FUNCTION inventory_guard_consumption() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status<>'pending' OR NEW.status NOT IN ('confirmed','cancelled') OR NEW.version<>OLD.version+1
 OR ROW(NEW.id,NEW.consultation_id,NEW.veterinarian_id,NEW.reason,NEW.lines,NEW.created_at)
 IS DISTINCT FROM ROW(OLD.id,OLD.consultation_id,OLD.veterinarian_id,OLD.reason,OLD.lines,OLD.created_at) THEN
  RAISE EXCEPTION 'consumption cannot be rewritten' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER inventory_consumption_guard BEFORE UPDATE ON inventory_consumption FOR EACH ROW EXECUTE FUNCTION inventory_guard_consumption();
