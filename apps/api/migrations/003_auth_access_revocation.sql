CREATE FUNCTION auth_revoke_changed_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.active IS DISTINCT FROM OLD.active
     OR NEW.email IS DISTINCT FROM OLD.email
     OR (OLD."emailVerified" AND NOT NEW."emailVerified") THEN
    DELETE FROM auth_session WHERE "userId"=OLD.id;
    INSERT INTO auth_audit(user_id,action) VALUES(OLD.id,'access_changed_sessions_revoked');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER auth_user_access_changed BEFORE UPDATE OF role,active,email,"emailVerified" ON auth_user
FOR EACH ROW EXECUTE FUNCTION auth_revoke_changed_access();
