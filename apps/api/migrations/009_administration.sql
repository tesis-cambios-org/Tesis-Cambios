ALTER TABLE agenda_service ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0),
 ADD COLUMN price numeric(10,2) CHECK(price>=0), ADD COLUMN currency text NOT NULL DEFAULT 'NIO' CHECK(currency='NIO');
ALTER TABLE clinical_diagnosis_catalog ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0);
ALTER TABLE agenda_veterinarian ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0);
CREATE TABLE admin_catalog (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('specialties','categories','suppliers','products')),
 code text NOT NULL, name text NOT NULL, active boolean NOT NULL, demonstration boolean NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), data jsonb NOT NULL DEFAULT '{}'::jsonb,
 UNIQUE(kind,code), UNIQUE(kind,id), CHECK(length(code) BETWEEN 1 AND 60), CHECK(length(name) BETWEEN 1 AND 160)
);
CREATE TABLE admin_product (
 id uuid PRIMARY KEY REFERENCES admin_catalog(id) ON DELETE RESTRICT,
 category_id uuid NOT NULL, category_kind text NOT NULL DEFAULT 'categories' CHECK(category_kind='categories'),
 supplier_id uuid, supplier_kind text NOT NULL DEFAULT 'suppliers' CHECK(supplier_kind='suppliers'),
 unit text NOT NULL CHECK(length(unit) BETWEEN 1 AND 40),
 purchase_price numeric(10,2) CHECK(purchase_price>=0), sale_price numeric(10,2) CHECK(sale_price>=0),
 minimum_stock integer CHECK(minimum_stock BETWEEN 0 AND 1000000), expiry_warning_days integer CHECK(expiry_warning_days BETWEEN 0 AND 3650),
 perishable boolean NOT NULL, currency text NOT NULL DEFAULT 'NIO' CHECK(currency='NIO'),
 FOREIGN KEY(category_kind,category_id) REFERENCES admin_catalog(kind,id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_kind,supplier_id) REFERENCES admin_catalog(kind,id) ON DELETE RESTRICT
);
CREATE TABLE admin_vet_specialty (
 veterinarian_id uuid NOT NULL REFERENCES agenda_veterinarian(user_id) ON DELETE RESTRICT,
 specialty_id uuid NOT NULL, kind text NOT NULL DEFAULT 'specialties' CHECK(kind='specialties'),
 PRIMARY KEY(veterinarian_id,specialty_id), FOREIGN KEY(kind,specialty_id) REFERENCES admin_catalog(kind,id) ON DELETE RESTRICT
);
CREATE TABLE admin_audit (
 id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 action text NOT NULL, entity text NOT NULL, entity_id uuid NOT NULL, reason text NOT NULL,
 before_data jsonb, after_data jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_date ON admin_audit(created_at DESC,id);
CREATE TABLE admin_request (
 actor_id uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT, request_key uuid NOT NULL,
 request_hash text NOT NULL, result jsonb NOT NULL, PRIMARY KEY(actor_id,request_key)
);
CREATE TABLE admin_staff_invitation (
 id uuid PRIMARY KEY, email text NOT NULL, role text NOT NULL CHECK(role IN ('veterinarian','cashier','administrator')),
 created_by uuid NOT NULL REFERENCES auth_user(id) ON DELETE RESTRICT,
 active boolean NOT NULL DEFAULT true, accepted_by uuid REFERENCES auth_user(id) ON DELETE RESTRICT,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admin_invitation_pending_email ON admin_staff_invitation(email) WHERE active;
