-- Preserve independent-photo conversations; post attachments get distinct targets.
ALTER TABLE app.photo_interactions ALTER COLUMN photo_id DROP NOT NULL;
ALTER TABLE app.photo_interactions ADD COLUMN media_id uuid REFERENCES app.media_assets(id) ON DELETE CASCADE;
ALTER TABLE app.photo_interactions ADD CONSTRAINT photo_interaction_target CHECK ((photo_id IS NULL) <> (media_id IS NULL));
CREATE INDEX attachment_interactions_media ON app.photo_interactions(media_id,created_at,id);
CREATE UNIQUE INDEX attachment_one_reaction ON app.photo_interactions(media_id,author_id) WHERE kind='reaction';
CREATE FUNCTION app.can_attachment_conversation(media uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
 SELECT EXISTS(SELECT FROM app.media_assets m WHERE m.id=media AND m.post_id IS NOT NULL AND m.state='attached' AND app.can_post(m.post_id) AND app.can_media(m.id) AND (app.media_deadline(m.id) IS NULL OR app.media_deadline(m.id)>statement_timestamp()))
$$;
REVOKE ALL ON FUNCTION app.can_attachment_conversation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.can_attachment_conversation(uuid) TO porchday_social;
ALTER POLICY photo_interactions_read ON app.photo_interactions USING(
 (app.can_photo(photo_id) OR app.can_attachment_conversation(media_id)) AND NOT app.blocked(author_id,app.actor())
 AND EXISTS(SELECT FROM jsonb_array_elements(envelope->'recipients') r WHERE r->>'memberId'=app.actor()::text));
ALTER POLICY photo_interactions_insert ON app.photo_interactions WITH CHECK(
 app.may_write() AND (app.can_photo(photo_id) OR app.can_attachment_conversation(media_id)) AND author_id=app.actor());
ALTER POLICY photo_interactions_delete ON app.photo_interactions USING(
 app.may_write() AND (app.can_photo(photo_id) OR app.can_attachment_conversation(media_id)) AND
 (author_id=app.actor() OR EXISTS(SELECT FROM app.photos p WHERE p.id=photo_id AND p.owner_id=app.actor()) OR EXISTS(SELECT FROM app.media_assets m WHERE m.id=media_id AND m.owner_id=app.actor())));
CREATE OR REPLACE FUNCTION app.photo_interaction_removed(p uuid,i uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,app AS $$
 SELECT (app.can_photo(p) OR app.can_attachment_conversation(p)) AND EXISTS(SELECT FROM app.deletion_ledger WHERE kind='photo_interactions' AND object_id=i)
$$;
-- Existing deletion ledger, export invalidation and restore replay apply to both targets.
DO $migration$
DECLARE definition text; target text; needle text:='app.can_photo(i.photo_id)';
BEGIN
 FOREACH target IN ARRAY ARRAY['app.author_key(uuid)','app.member_handles(uuid[])'] LOOP
  SELECT pg_get_functiondef(target::regprocedure) INTO definition;
  IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'UNRECOGNIZED_PHOTO_INTERACTION_READER';END IF;
  EXECUTE replace(definition,needle,'(app.can_photo(i.photo_id) OR app.can_attachment_conversation(i.media_id))');
 END LOOP;
 SELECT pg_get_functiondef('app.export_window(text,timestamptz,text,integer,text)'::regprocedure) INTO definition;
 needle:=$n$to_jsonb(i)||jsonb_build_object('effective_expires_at',p.expires_at,'parent_id',i.photo_id) FROM app.photo_interactions i JOIN app.photos p ON p.id=i.photo_id WHERE section='photo_interactions' AND i.author_id=app.actor() AND i.created_at<=snapshot_at AND(p.expires_at IS NULL OR p.expires_at>statement_timestamp())$n$;
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'UNRECOGNIZED_PHOTO_INTERACTION_EXPORT';END IF;
 EXECUTE replace(definition,needle,$n$to_jsonb(i)||jsonb_build_object('effective_expires_at',coalesce(p.expires_at,app.media_deadline(i.media_id)),'parent_id',coalesce(i.photo_id,i.media_id)) FROM app.photo_interactions i LEFT JOIN app.photos p ON p.id=i.photo_id WHERE section='photo_interactions' AND i.author_id=app.actor() AND i.created_at<=snapshot_at AND(coalesce(p.expires_at,app.media_deadline(i.media_id)) IS NULL OR coalesce(p.expires_at,app.media_deadline(i.media_id))>statement_timestamp())$n$);
END $migration$;
