import type {Hono} from 'hono';
import {z} from 'zod';
import {canonicalJson,verifyStatement,type EncryptedEnvelope} from '@porchday/crypto';
import type {Db} from './db';
import {envelopeSchema} from './social-contract';
import type {RouteDependencies,SocialContext} from './social-media';
import type {Env,Variables} from './types';
export interface ConversationDependencies extends RouteDependencies {
 body<T>(c:SocialContext,schema:z.ZodType<T>,maxBytes?:number):Promise<T>;
 writeAllowed(db:Db):Promise<void>;
 checkEnvelope(db:Db,member:string,e:EncryptedEnvelope,kind:string,options?:{postId?:string;photoInteractionId?:string;photoInteractionParentId?:string;photoInteractionRevision?:number;allowPast?:boolean}):Promise<unknown>;
}
export function registerConversationInteractions(app:Hono<{Bindings:Env;Variables:Variables}>,deps:ConversationDependencies,attachment:boolean){
 const {tx,body,fail,id,writeAllowed,checkEnvelope}=deps,path=attachment?'/media/:id/interactions':'/photos/:id/interactions',column=attachment?'media_id':'photo_id';
 async function target(db:Db,p:string){
  const [row]=attachment?await db`select m.id,m.owner_id,m.post_id,p.audience,p.group_id,app.media_deadline(m.id) as expires_at from app.media_assets m join app.posts p on p.id=m.post_id where m.id=${p} and app.can_attachment_conversation(m.id)`:
   await db`select *, 'photo'::text as audience,null::uuid as group_id from app.photos where id=${p}`;
  if(!row)fail('NOT_FOUND',404);return row;
 }
 const options=(root:any,parent:string,revision=1)=>attachment?{postId:root.post_id,allowPast:revision>1}:{photoInteractionId:root.id,photoInteractionParentId:parent,photoInteractionRevision:revision,allowPast:revision>1};
 function context(root:any,e:EncryptedEnvelope['context']){if(!['comment','reaction'].includes(e.kind)||e.audience!==root.audience||e.groupId!==root.group_id||!e.parentId)fail('ENVELOPE_CONTEXT');if((e.expiresAt?Date.parse(e.expiresAt):null)!==(root.expires_at?new Date(root.expires_at).getTime():null))fail('INHERITED_DEADLINE');}
 app.get(path,async c=>c.json(await tx(c,async db=>{
  const p=id(c.req.param('id'));await target(db,p);let cursor:{at:string;id:string}|undefined;
  const after=c.req.query('after');if(after){try{cursor=z.object({at:z.string().datetime({offset:true}),id:z.string().uuid()}).strict().parse(JSON.parse(after));}catch{fail('INVALID_CURSOR');}}
  const rows=await db`select i.*,coalesce(i.photo_id,i.media_id) as photo_id,to_char(i.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as cursor_at,h.handle as author_handle from app.photo_interactions i left join lateral app.member_handles(array[i.author_id]) h on true where ${db(column)}=${p} ${cursor?db`and(i.created_at,i.id)>(${cursor.at}::text::timestamptz,${cursor.id}::uuid)`:db``} order by i.created_at,i.id limit 26`;
  const [own]=await db`select i.*,coalesce(i.photo_id,i.media_id) as photo_id,h.handle as author_handle from app.photo_interactions i left join lateral app.member_handles(array[i.author_id]) h on true where ${db(column)}=${p} and kind='reaction' and parent_id is null and author_id=${c.get('memberId')}`;
  const selected=rows.slice(0,25);return {items:selected,own_reaction:own||null,next:rows.length>25?JSON.stringify({at:selected[24].cursor_at,id:selected[24].id}):null};
 })));
 app.post(path,async c=>{
  const b=await body(c,z.object({envelope:envelopeSchema}).strict(),600000),p=id(c.req.param('id')),e=b.envelope.context;
  return c.json(await tx(c,async db=>{
   await writeAllowed(db);await db`select app.lock_epoch()`;const root=await target(db,p);id(e.id);context(root,e);if(e.revision!==1)fail('ENVELOPE_CONTEXT');
   const parent=e.parentId===p?null:id(e.parentId!);
   if(parent){const [row]=await db`select id from app.photo_interactions where id=${parent} and ${db(column)}=${p} and kind='comment'`;if(!row)fail('NOT_FOUND',404);}
   const [removed]=await db`select app.photo_interaction_removed(${p}::uuid,${e.id}::uuid) as removed`;if(removed.removed)fail('INTERACTION_REMOVED',409);
   const [existing]=await db`select id from app.photo_interactions where id=${e.id}`;
   if(existing){const [same]=await db`select id from app.photo_interactions where id=${e.id} and ${db(column)}=${p} and author_id=${c.get('memberId')} and envelope=${db.json(b.envelope)}`;if(!same)fail('INTERACTION_CHANGED',409);return {id:e.id};}
   await checkEnvelope(db,c.get('memberId'),b.envelope,e.kind,options(root,e.parentId!));
   const [key]=await db`select id,member_id,public_key,fingerprint from app.device_keys where id=${e.authorDeviceId} and member_id=${c.get('memberId')} and revoked_at is null`;
   if(e.kind==='reaction')await db`delete from app.photo_interactions where ${db(column)}=${p} and parent_id is not distinct from ${parent}::uuid and author_id=${c.get('memberId')} and kind='reaction'`;
   await db`insert into app.photo_interactions(id,${db(column)},parent_id,author_id,kind,envelope,author_key) values(${e.id},${p},${parent},${c.get('memberId')},${e.kind},${db.json(b.envelope)},${db.json(key)})`;
   return {id:e.id};
  }),201);
 });
 app.put(path+'/:interaction',async c=>{
  const b=await body(c,z.object({envelope:envelopeSchema,expected_revision:z.number().int().positive(),lifecycle:z.any()}).strict(),600000),p=id(c.req.param('id')),key=id(c.req.param('interaction')),e=b.envelope.context;
  return c.json(await tx(c,async db=>{
   await writeAllowed(db);await db`select app.lock_epoch()`;const root=await target(db,p);
   const [row]=await db`select * from app.photo_interactions where id=${key} and ${db(column)}=${p} for update`;if(!row)fail('NOT_FOUND',404);
   if(row.author_id!==c.get('memberId')||row.kind!=='comment')fail('FORBIDDEN',403);
   const [same]=await db`select id from app.photo_interactions where id=${key} and envelope=${db.json(b.envelope)}`;if(same&&row.revision===b.expected_revision+1)return {id:key,revision:row.revision};
   if(row.revision!==b.expected_revision)fail('REVISION_CHANGED',409);
   const old=row.envelope.context;context(root,e);
   if(e.id!==key||e.kind!=='comment'||e.authorId!==old.authorId||e.createdAt!==old.createdAt||e.parentId!==old.parentId||e.expiresAt!==old.expiresAt||e.revision!==row.revision+1)fail('ENVELOPE_CONTEXT');
   await checkEnvelope(db,c.get('memberId'),b.envelope,'comment',options(root,e.parentId!,e.revision));
   const [author]=await db`select id,member_id,public_key,fingerprint from app.device_keys where id=${e.authorDeviceId} and member_id=${c.get('memberId')} and revoked_at is null`;
   try{const proof=await verifyStatement(b.lifecycle,author.public_key);if(canonicalJson(proof)!==canonicalJson({purpose:'porchday-lifecycle',id:key,revision:e.revision,expiresAt:e.expiresAt}))fail('INVALID_PROOF',403);}catch{fail('INVALID_PROOF',403);}
   await db`update app.photo_interactions set envelope=${db.json(b.envelope)},author_key=${db.json(author)},revision=${e.revision},edited_at=now() where id=${key}`;
   return {id:key,revision:e.revision};
  }));
 });
 app.delete(path+'/:interaction',async c=>c.json(await tx(c,async db=>{await writeAllowed(db);await db`select app.lock_epoch()`;const p=id(c.req.param('id'));await target(db,p);await db`delete from app.photo_interactions where id=${id(c.req.param('interaction'))} and ${db(column)}=${p}`;return {ok:true};})));
}
