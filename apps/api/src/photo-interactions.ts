import type {Hono} from 'hono';
import type {Db} from './db';
import type {Env,Variables} from './types';
import {registerConversationInteractions,type ConversationDependencies} from './conversation-interactions';
export async function photoInteractionSnapshot(db:Db,photo:string){
 const [lock]=await db`select app.lock_epoch() as epoch`;
 const devices=await db`select * from app.photo_interaction_devices(${photo}::uuid)`;
 const members=await db`select * from app.photo_interaction_members(${photo}::uuid)`;
 const keyed=new Set(devices.map(d=>d.member_id));
 return {epoch:Number(lock.epoch),devices,pending_members:members.filter(m=>!keyed.has(m.member_id)).map(m=>m.member_id)};
}
export function registerPhotoInteractionRoutes(app:Hono<{Bindings:Env;Variables:Variables}>,deps:ConversationDependencies){
 const {tx,id,fail}=deps;
 app.get('/photos/:id/interactions/audience',async c=>c.json(await tx(c,async db=>{const p=id(c.req.param('id'));const [photo]=await db`select id from app.photos where id=${p}`;if(!photo)fail('NOT_FOUND',404);return photoInteractionSnapshot(db,p);})));
 registerConversationInteractions(app,deps,false);
}
