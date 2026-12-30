-- Existing accounts remain optional. All subsequent accounts require verified 2FA.
ALTER TABLE public.auth_user ADD COLUMN mfa_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.auth_user ALTER COLUMN mfa_required SET DEFAULT true;
