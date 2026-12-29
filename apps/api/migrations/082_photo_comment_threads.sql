-- Existing flat comments become root comments without changing their signed content.
ALTER TABLE app.photo_interactions ADD COLUMN parent_id uuid REFERENCES app.photo_interactions(id) ON DELETE CASCADE;
ALTER TABLE app.photo_interactions ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0);
ALTER TABLE app.photo_interactions ADD COLUMN edited_at timestamptz;
CREATE INDEX photo_interaction_parent ON app.photo_interactions(parent_id);
DROP INDEX app.photo_one_reaction;
DROP INDEX app.attachment_one_reaction;
CREATE UNIQUE INDEX photo_one_reaction ON app.photo_interactions(photo_id,author_id) WHERE kind='reaction' AND parent_id IS NULL;
CREATE UNIQUE INDEX attachment_one_reaction ON app.photo_interactions(media_id,author_id) WHERE kind='reaction' AND parent_id IS NULL;
CREATE UNIQUE INDEX photo_comment_one_reaction ON app.photo_interactions(parent_id,author_id) WHERE kind='reaction' AND parent_id IS NOT NULL;
CREATE POLICY photo_interactions_update ON app.photo_interactions FOR UPDATE
 USING(app.may_write() AND author_id=app.actor() AND kind='comment' AND(app.can_photo(photo_id) OR app.can_attachment_conversation(media_id)))
 WITH CHECK(app.may_write() AND author_id=app.actor() AND kind='comment' AND(app.can_photo(photo_id) OR app.can_attachment_conversation(media_id)));
GRANT UPDATE(envelope,author_key,revision,edited_at) ON app.photo_interactions TO porchday_social;
CREATE FUNCTION app.journal_photo_comment_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,app AS $$
BEGIN
 IF NEW.envelope IS DISTINCT FROM OLD.envelope THEN
  PERFORM app.append_safety_decision(jsonb_build_object('action','revision','kind','photo_interactions','id',NEW.id,'revision',NEW.revision));
  UPDATE app.data_transfer_jobs SET state='invalidated' WHERE member_id=OLD.author_id AND kind='export' AND state IN('pending','complete');
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER journal_photo_comment_revision AFTER UPDATE OF envelope ON app.photo_interactions FOR EACH ROW EXECUTE FUNCTION app.journal_photo_comment_revision();
REVOKE ALL ON FUNCTION app.journal_photo_comment_revision() FROM PUBLIC;
DO $migration$
DECLARE definition text;needle text;
BEGIN
 SELECT pg_get_functiondef('app.replay_safety_batch(jsonb)'::regprocedure) INTO definition;
 needle:=$n$IF kind IN('posts','comments') THEN$n$;
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'UNRECOGNIZED_REVISION_REPLAY';END IF;
 EXECUTE replace(definition,needle,$n$IF kind IN('posts','comments','photo_interactions') THEN$n$);
 SELECT pg_get_functiondef('app.export_window(text,timestamptz,text,integer,text)'::regprocedure) INTO definition;
 needle:=$n$'parent_id',coalesce(i.photo_id,i.media_id)$n$;
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'UNRECOGNIZED_INTERACTION_EXPORT';END IF;
 EXECUTE replace(definition,needle,$n$'parent_id',coalesce(i.parent_id,i.photo_id,i.media_id)$n$);
END $migration$;
-- Existing report disclosure and moderator audit also cover photo comments.
DO $migration$
DECLARE definition text;needle text:='IF NOT FOUND THEN DELETE FROM app.comments WHERE id=r.target_id AND author_id=r.target_member; END IF;';
BEGIN
 SELECT pg_get_functiondef('app.moderate_report(text,uuid,text,text)'::regprocedure) INTO definition;
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'UNRECOGNIZED_REPORT_REMOVAL';END IF;
 EXECUTE replace(definition,needle,needle||' IF NOT FOUND THEN DELETE FROM app.photo_interactions WHERE id=r.target_id AND author_id=r.target_member; END IF;');
END $migration$;
