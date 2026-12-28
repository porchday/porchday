import {CommentCount} from './CommentCount';
import {CommentInput} from './CommentInput';
import {Tags,useMentionResolver,validTags,type PersonTag} from './PeopleTags';
import {PostText} from './PostText';
import {ReportDialog} from './ReportDialog';
import {useNearViewport} from './near-viewport';
import {ReactionChips} from './ReactionChips';
import {EmojiPicker} from './EmojiPicker';
import {validateReactionPayload,type ReactionPayload} from '@porchday/crypto/reactions';
import {signStatement} from '@porchday/crypto';
import React,{useEffect,useRef,useState} from 'react';
import {get,request,del,items,message,relativeDate,localDate,type EncryptedEnvelope,type Device,type Content} from './api';
import {useVault} from './vault';
import {Alert,Button,Icon,useAction} from './ui';
import type {PhotoRow} from './photo-record';
export type PhotoConversationTarget=Pick<PhotoRow,'id'|'owner_id'|'expires_at'> & {attachment?:{postId:string;audience:EncryptedEnvelope['context']['audience'];groupId:string|null}};
export const photoEmoji=[{id:'like',icon:'👍'},{id:'love',icon:'❤️'},{id:'laugh',icon:'😄'},{id:'celebrate',icon:'🎉'},{id:'care',icon:'🤗'},{id:'sunshine',icon:'☀️'}];
type Row={id:string;photo_id:string;parent_id?:string|null;revision?:number;created_at?:string;edited_at?:string|null;author_id:string;author_handle?:string;author_key:Device;kind:'comment'|'reaction';envelope:EncryptedEnvelope;content?:Content;error?:string};
export function validatePhotoInteraction(row:Row,photo:PhotoConversationTarget){
 const c=row.envelope.context;
 if(c.id!==row.id||c.authorId!==row.author_id||row.photo_id!==photo.id||c.parentId!==(row.parent_id||photo.id)||c.audience!==(photo.attachment?.audience??'photo')||c.groupId!==(photo.attachment?.groupId??null)||c.kind!==row.kind||!['comment','reaction'].includes(c.kind)||c.revision!==(row.revision??1)||
 (c.expiresAt?Date.parse(c.expiresAt):null)!==(photo.expires_at?Date.parse(photo.expires_at):null))throw Error('Photo conversation identity did not match its signed content.');
}
export function PhotoInteractions({photo,notifyChanges=false}:{photo:PhotoConversationTarget;notifyChanges?:boolean}){
 const route=`/${photo.attachment?'media':'photos'}/${photo.id}/interactions`,{ref,near}=useNearViewport<HTMLElement>();
 const vault=useVault(),action=useAction(),resolveMentions=useMentionResolver();
 const [expired,setExpired]=useState(false),[expanded,setExpanded]=useState(false),[rows,setRows]=useState<Row[]>([]),[ownReaction,setOwnReaction]=useState<Row|null>(null),[next,setNext]=useState<string|null>(null),[text,setText]=useState('');
 const [tags,setTags]=useState<PersonTag[]>([]),[reply,setReply]=useState<Row|null>(null),[editing,setEditing]=useState<Row|null>(null),[editText,setEditText]=useState(''),[report,setReport]=useState<Row|null>(null);
 const [picker,setPicker]=useState<string|null>(null),addButton=useRef<HTMLButtonElement>(null),composer=useRef<HTMLTextAreaElement>(null);
 const generation=useRef(0),pages=useRef(1),pending=useRef<{key:string;envelope:EncryptedEnvelope;lifecycle?:unknown}|null>(null);
 async function openRows(result:any){return Promise.all(items<Row>(result).map(async row=>{try{validatePhotoInteraction(row,photo);const content=await vault.open(row);if(row.kind==='reaction')await validateReactionPayload(content);return {...row,content};}catch(error){return {...row,error:message(error)};}}));}
 async function load(after?:string){const token=++generation.current;try{
  let cursor=after,opened:Row[]=[],result:any,own:Row|null=null;const count=after?1:pages.current;
  for(let page=0;page<count;page++){
   result=await get(route+(cursor?'?after='+encodeURIComponent(cursor):''));opened.push(...await openRows(result));
   if(result.own_reaction){const row=result.own_reaction as Row;validatePhotoInteraction(row,photo);if(row.author_id!==vault.member.id||row.kind!=='reaction'||row.parent_id)throw Error('Reaction identity did not match.');own={...row};try{own.content=await vault.open(row);await validateReactionPayload(own.content);}catch(error){own.error=message(error);}}
   if(!result.next)break;if(result.next===cursor)throw Error('Comments could not be loaded. Try again.');cursor=result.next;
  }
  if(token===generation.current){if(after)pages.current++;setOwnReaction(own);setRows(old=>after?[...old,...opened.filter(r=>!old.some(o=>o.id===r.id))]:opened);setNext(result.next||null);}
 }catch(error){if(token===generation.current&&!after){setRows([]);setOwnReaction(null);}throw error;}}
 useEffect(()=>{const deadline=photo.expires_at?Date.parse(photo.expires_at):null;const check=()=>setExpired(deadline!==null&&Date.now()>=deadline);check();if(deadline===null)return;const timer=setInterval(check,1000);return()=>clearInterval(timer);},[photo.id,photo.expires_at]);
 useEffect(()=>{if(expired){generation.current++;pending.current=null;setRows([]);setOwnReaction(null);setText('');setReply(null);setEditing(null);}},[expired]);
 useEffect(()=>{pending.current=null;pages.current=1;setText('');setTags([]);setRows([]);setOwnReaction(null);setNext(null);setReply(null);setEditing(null);setPicker(null);setReport(null);},[photo.id,vault.member.id]);
 useEffect(()=>{if(near&&!expired)void action.run(()=>load());return()=>{generation.current++;};},[near,expired,photo.id,vault.member.id,vault.device.id]);
 useEffect(()=>{if(reply)composer.current?.focus();},[reply?.id]);
 useEffect(()=>{if(notifyChanges)return;const changed=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.kind===(photo.attachment?'attachment':'photo')&&detail.id===photo.id)void action.run(()=>load());};window.addEventListener('porchday:conversation-changed',changed);return()=>window.removeEventListener('porchday:conversation-changed',changed);},[photo.id,notifyChanges]);
 const notify=()=>{if(notifyChanges)window.dispatchEvent(new CustomEvent('porchday:conversation-changed',{detail:{kind:photo.attachment?'attachment':'photo',id:photo.id}}));};
 const write=vault.member.status==='active',root=photo.id;
 const ownFor=(parent:string)=>parent===root?ownReaction||rows.find(r=>r.kind==='reaction'&&!r.parent_id&&r.author_id===vault.member.id):rows.find(r=>r.kind==='reaction'&&r.parent_id===parent&&r.author_id===vault.member.id);
 async function send(kind:'comment'|'reaction',value:string|ReactionPayload,parent=root){await action.runSave(async()=>{
  const own=ownFor(parent);if(kind==='reaction'&&own?.content&&(typeof value==='string'?own.content.emoji===value:own.content.emoji===value.emoji&&own.content.unicode===('unicode' in value?value.unicode:undefined))){await del(`${route}/${own.id}`);await load();notify();return;}
  const commentTags=kind==='comment'?await resolveMentions(String(value),tags):[],key=kind+':'+parent+':'+JSON.stringify([value,commentTags]);
  if(!pending.current||pending.current.key!==key)pending.current={key,envelope:await vault.seal(kind==='comment'?{text:value,tags:commentTags}:await validateReactionPayload(value),{kind,audience:photo.attachment?.audience??'photo',groupId:photo.attachment?.groupId??null,parentId:parent,expiresAt:photo.expires_at?new Date(photo.expires_at).toISOString():null},photo.attachment?.postId??root)};
  try{await request(route,{method:'POST',body:JSON.stringify({envelope:pending.current.envelope})});}
  catch(error){if(error&&typeof error==='object'&&'code' in error&&['AUDIENCE_CHANGED','INVALID_CREATION_TIME'].includes(String(error.code)))pending.current=null;throw error;}
  pending.current=null;if(kind==='comment'){setText('');setTags([]);setReply(null);}else setPicker(null);await load();notify();
 });}
 async function saveEdit(row:Row){await action.runSave(async()=>{
  const key='edit:'+row.id+':'+row.envelope.context.revision+':'+editText;
  if(!pending.current||pending.current.key!==key){const envelope=await vault.seal({...row.content,text:editText.trim(),tags:await resolveMentions(editText,validTags(row.content?.tags))},{...row.envelope.context,authorDeviceId:vault.device.id,revision:row.envelope.context.revision+1},photo.attachment?.postId??root);const lifecycle=await signStatement({purpose:'porchday-lifecycle',id:row.id,revision:envelope.context.revision,expiresAt:envelope.context.expiresAt},vault.privateKey);pending.current={key,envelope,lifecycle};}
  try{await request(`${route}/${row.id}`,{method:'PUT',body:JSON.stringify({envelope:pending.current.envelope,lifecycle:pending.current.lifecycle,expected_revision:row.envelope.context.revision})});}
  catch(error){if(error&&typeof error==='object'&&'code' in error&&String(error.code)==='AUDIENCE_CHANGED')pending.current=null;throw error;}
  pending.current=null;setEditing(null);setEditText('');await load();notify();
 });}
 async function remove(row:Row){if(!confirm('Delete this comment and its replies?'))return;await action.runSave(async()=>{await del(`${route}/${row.id}`);const removed=new Set([row.id]);for(let changed=true;changed;){changed=false;for(const child of rows)if(child.parent_id&&removed.has(child.parent_id)&&!removed.has(child.id)){removed.add(child.id);changed=true;}}if(reply&&removed.has(reply.id))setReply(null);if(editing&&removed.has(editing.id))setEditing(null);await load();notify();});}
 function reactionControls(parent:string){const reactions=rows.filter(r=>r.kind==='reaction'&&!r.error&&(r.parent_id||root)===parent),own=ownFor(parent);if(own&&!own.error&&!reactions.some(r=>r.id===own.id))reactions.push(own);
  return <><ReactionChips key={parent+':'+vault.member.id+':'+vault.device.id} viewerId={vault.member.id} entries={reactions.map(row=>({memberId:row.author_id,handle:row.author_id===vault.member.id?vault.member.handle:row.author_handle,payload:row.content as ReactionPayload}))} more={next?()=>void action.run(()=>load(next)):undefined} busy={action.busy} disabled={!write||action.busy} onToggle={value=>void send('reaction',value,parent)}/><button type="button" className="reaction-add" aria-label={parent===root?'Add a reaction':'React to comment'} aria-expanded={picker===parent} disabled={!write||action.busy} onClick={event=>{addButton.current=event.currentTarget;setPicker(parent);}}><Icon name="smile" size={18}/><Icon name="plus" size={10}/></button></>;
 }
 const comments=rows.filter(r=>r.kind==='comment'),ids=new Set(comments.map(r=>r.id));
 function branch(row:Row,depth=0):React.ReactNode{return <div key={row.id} className={`comment-branch depth-${Math.min(depth,2)}`} data-comment-id={row.id}><article className="comment"><div className="comment-main">
  {editing?.id===row.id?<form className="photo-comment-composer" onSubmit={event=>{event.preventDefault();if(editText.trim())void saveEdit(row);}}><label>Edit comment<textarea autoFocus maxLength={5000} value={editText} disabled={action.busy} onChange={event=>setEditText(event.target.value)} rows={3}/></label><div className="button-row"><Button variant="primary compact" type="submit" busy={action.busy} disabled={!editText.trim()}>Save changes</Button><Button variant="quiet compact" type="button" disabled={action.busy} onClick={()=>setEditing(null)}>Cancel</Button></div></form>:<div className="comment-bubble"><div><strong>@{row.author_id===vault.member.id?vault.member.handle:row.author_handle||'member'}</strong>{row.created_at&&<time title={localDate(row.created_at)}>{relativeDate(row.created_at)}{row.edited_at?' · Edited':''}</time>}</div>{row.parent_id&&!ids.has(row.parent_id)&&<small>Reply to a comment not shown here.</small>}<p>{row.error||<PostText text={String(row.content?.text||'')} tags={row.content?.tags}/>}</p><Tags value={row.content?.tags}/></div>}
  <div className="comment-tools">{!row.error&&reactionControls(row.id)}<button type="button" className="text-button" disabled={!write||action.busy||!!row.error} onClick={()=>setReply(row)}>Reply</button><button type="button" className="text-button" onClick={()=>setReport(row)}>Report</button>{write&&row.author_id===vault.member.id&&!row.error&&<button type="button" className="text-button" disabled={action.busy} onClick={()=>{setEditing(row);setEditText(String(row.content?.text||''));}}>Edit</button>}{write&&(row.author_id===vault.member.id||photo.owner_id===vault.member.id)&&<button type="button" className="text-button" aria-label="Delete comment" disabled={action.busy} onClick={()=>void remove(row)}>Delete</button>}</div>
 </div></article>{comments.filter(child=>child.parent_id===row.id).map(child=>branch(child,depth+1))}</div>;}
 if(expired)return <p>This photo has expired.</p>;
 return <section ref={ref} className="photo-conversation" aria-label="Photo comments and reactions">
  <div className="post-actions"><div className="reaction-area"><div className="reaction-chips">{reactionControls(root)}</div></div><button type="button" className="text-button comment-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><Icon name="comment" size={18}/><CommentCount count={comments.length}/></button></div>
  {picker&&<EmojiPicker onSelect={value=>send('reaction',value,picker)} onClose={()=>setPicker(null)} busy={action.busy} error={action.error} returnFocusRef={addButton}/>}
  {!picker&&<Alert>{action.error}</Alert>}
  {rows.some(r=>r.kind==='reaction'&&r.error)&&<p className="small-copy">Some reactions could not be opened.</p>}
  {next&&!expanded&&<button type="button" className="text-button" disabled={action.busy} onClick={()=>action.run(()=>load(next))}>Load more reactions and comments</button>}
  {expanded&&<section className="comments" aria-label="Comments">
   {comments.filter(row=>!row.parent_id||!ids.has(row.parent_id)).map(row=>branch(row))}
   {next&&<Button busy={action.busy} onClick={()=>action.run(()=>load(next))}>Load more comments and reactions</Button>}
   {write&&<form className="photo-comment-composer" onSubmit={e=>{e.preventDefault();if(text.trim())void send('comment',text.trim(),reply?.id??root);}}>{reply&&<div className="reply-context">Replying to @{reply.author_id===vault.member.id?vault.member.handle:reply.author_handle||'member'} <button type="button" className="text-button" disabled={action.busy} onClick={()=>setReply(null)}>Cancel reply</button></div>}<CommentInput label={reply?'Reply':'Comment'} value={text} onChange={setText} reply={!!reply} busy={action.busy} inputRef={composer} submitLabel={reply?'Post reply':'Post comment'}/></form>}
  </section>}
  {report&&<ReportDialog row={report} content={report.content??null} onClose={()=>setReport(null)}/>}
 </section>;
}
