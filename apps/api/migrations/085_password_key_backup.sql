-- Password changes replace only the client-encrypted capsule in the same
-- transaction as the credential update. Existing recovery keys remain intact.
CREATE FUNCTION app.auth_password_backup(member uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
 SELECT envelope->'password_backup' FROM app.encrypted_key_backups WHERE member_id=member;
$$;
CREATE FUNCTION app.auth_replace_password_backup(member uuid, previous jsonb, replacement jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
DECLARE changed integer;
BEGIN
 UPDATE app.encrypted_key_backups SET envelope=jsonb_set(envelope,'{password_backup}',replacement),updated_at=now()
 WHERE member_id=member AND envelope->'password_backup'=previous;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN changed=1;
END;
$$;
REVOKE ALL ON FUNCTION app.auth_password_backup(uuid),app.auth_replace_password_backup(uuid,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.auth_password_backup(uuid),app.auth_replace_password_backup(uuid,jsonb,jsonb) TO porchday_auth;
CREATE FUNCTION app.capture_password_backup_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
BEGIN
 IF OLD.envelope->'password_backup' IS NOT NULL AND NEW.envelope->'password_backup' IS DISTINCT FROM OLD.envelope->'password_backup' THEN
  PERFORM app.append_safety_decision(jsonb_build_object('action','key_backup','id',NEW.member_id));
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app.capture_password_backup_change() FROM PUBLIC;
CREATE TRIGGER journal_password_backup AFTER UPDATE OF envelope ON app.encrypted_key_backups FOR EACH ROW EXECUTE FUNCTION app.capture_password_backup_change();
