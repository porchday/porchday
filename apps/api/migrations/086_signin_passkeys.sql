CREATE TABLE public.auth_signin_passkeys (
 id text PRIMARY KEY,
 "userId" text NOT NULL REFERENCES public.auth_user(id) ON DELETE CASCADE,
 public_key text NOT NULL,
 counter bigint NOT NULL DEFAULT 0 CHECK(counter>=0),
 transports jsonb NOT NULL DEFAULT '[]',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX signin_passkeys_user ON public.auth_signin_passkeys("userId");
REVOKE ALL ON public.auth_signin_passkeys FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.auth_signin_passkeys TO porchday_auth;
CREATE FUNCTION app.capture_signin_passkey_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  PERFORM app.append_safety_decision(jsonb_build_object('action','security_hold','id',OLD."userId")); RETURN OLD;
 END IF;
 PERFORM app.append_safety_decision(jsonb_build_object('action','security_hold','id',NEW."userId")); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app.capture_signin_passkey_change() FROM PUBLIC;
CREATE TRIGGER journal_signin_passkey AFTER INSERT OR DELETE OR UPDATE OF public_key ON public.auth_signin_passkeys FOR EACH ROW EXECUTE FUNCTION app.capture_signin_passkey_change();
