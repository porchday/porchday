-- Null preserves the existing password protocol. New web clients supply a
-- separately derived authentication credential; content-unlocking passwords
-- and key derivation material are never submitted with those requests.
ALTER TABLE public.auth_user ADD COLUMN password_salt text CHECK(password_salt IS NULL OR password_salt ~ '^[A-Za-z0-9+/]{22}==$');
