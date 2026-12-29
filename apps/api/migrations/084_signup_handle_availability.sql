-- Only reveal availability to holders of a current, unclaimed invitation.
CREATE FUNCTION app.signup_handle_available(invitation_hash text, candidate text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
 SELECT CASE WHEN EXISTS (
   SELECT 1 FROM public.pilot_invitations WHERE token_hash=invitation_hash
   AND consumed_user IS NULL AND revoked_at IS NULL AND expires_at>now()
 ) THEN NOT EXISTS (SELECT 1 FROM app.profiles WHERE handle=candidate)
   AND NOT EXISTS (SELECT 1 FROM public.pilot_invitations WHERE handle=candidate AND consumed_user IS NOT NULL)
 ELSE NULL END;
$$;
REVOKE ALL ON FUNCTION app.signup_handle_available(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.signup_handle_available(text,text) TO porchday_auth;
