import {PostConversation} from "./PostConversation";
import {GalleryConversation} from "./GalleryConversation";
import {PhotoGallery,PhotoGalleryGroup,type GalleryPage,type GallerySource} from './PhotoGallery';
import {ReadableFeedItem} from "./FeedUnread";
import {ActivityAuthor,postAudienceLabel} from "./ActivityAuthor";
import {useCalendarScrollAnchor} from "./calendar-scroll-anchor";
import {AttachmentAlbumPicker} from "./AttachmentAlbumPicker";
import {verifyAttachmentDate,updateAttachmentDate,type AttachmentDate} from "./attachment-photo-date";
import type {PhotoProof} from "@porchday/crypto/photos";
import { useNearViewport } from "./near-viewport";
import React,{useEffect,useRef,useState} from "react";
import {get,items,message,accessLost,type Content,type MediaPayload,type SocialObject} from "./api";
import {useVault} from "./vault";
import {Alert,Button,Empty,Field,Loading,Modal,Icon,useAction} from "./ui";
import {EncryptedPhoto,PostCard,type PublishedPost} from "./Social";
import {PhotoCard,openPhoto,type PhotoRow} from "./PhotoCollection";
import {matchesAuthor,type AuthorFilter,type FeedContent} from "./feed-filters";
import {localDay,monthCells,calendarDate} from "./photo-calendar";
export type Entry={attachment_date?:AttachmentDate|null;id:string;kind:"photo"|"attachment"|"post";shared_at?:string;decoded?:Content;day:string;author_id:string;author_handle?:string;photo:PhotoRow|null;post:SocialObject|null;media?:MediaPayload;photoProof?:PhotoProof;error?:string};
export function usePhotos(month?:string,enabled=true,owned=false,content:FeedContent="photos",order:"date"|"shared"="date"){
 const vault=useVault(),action=useAction(),generation=useRef(0),loading=useRef(false);
 const [clock,setClock]=useState(Date.now());
 const [entries,setEntries]=useState<Entry[]>([]),[next,setNext]=useState<string|null>(null),[loaded,setLoaded]=useState(false);
 type Page={entries:Entry[];next:string|null};
 const pendingPage=useRef<{cursor?:string;work:Promise<Page|undefined>}|null>(null);
 async function load(after?:string):Promise<Page|undefined>{
  const pending=pendingPage.current;if(after&&pending){const page=await pending.work;if(pending.cursor===after)return page;}
  const work=performLoad(after);pendingPage.current={cursor:after,work};
  try{return await work;}finally{if(pendingPage.current?.work===work)pendingPage.current=null;}
 }
 async function performLoad(after?:string){
  if(after&&loading.current)return;
  const current=++generation.current;loading.current=true;
  let page:{entries:Entry[];next:string|null}|undefined;
  await action.run(async()=>{
   let result;
   try{result=await get("/photo-feed?"+new URLSearchParams({timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,...(content!=="photos"?{content}:{}),...(order!=="date"?{order}:{}),...(month?{month}:{}),...(owned?{owner:"me"}:{}),...(after?{after}:{})}));}catch(error){if(current===generation.current&&accessLost(error)){setEntries([]);setNext(null);}throw error;}
   const posts=new Map<string,ReturnType<typeof vault.open>>();
   const decoded=await Promise.all(items<Entry>(result).filter(entry=>!owned||entry.author_id===vault.member.id).map(async entry=>{
    if(entry.kind==="post"&&order==="shared")return entry;
    try{
     let media:MediaPayload|undefined,photoProof:PhotoProof|undefined,decoded:Content|undefined;
     if(entry.photo){let last:unknown=Error("No encrypted photo is available.");for(const grant of entry.photo.grants){try{const content=await openPhoto(vault,entry.photo,grant);media=content.media![0];photoProof=content.photoProof as PhotoProof;break;}catch(error){last=error;}}if(!media)throw last;}
     else if(entry.post){if(entry.attachment_date)await verifyAttachmentDate(vault,entry.attachment_date,entry.id,entry.post.id,entry.author_id,entry.day);if(!posts.has(entry.post.id))posts.set(entry.post.id,vault.open(entry.post));decoded=await posts.get(entry.post.id)!;media=entry.kind==="post"?decoded.media?.[0]:decoded.media?.find(m=>m.id===entry.id);}
     if(!media&&entry.kind!=="post")throw Error("This attachment was not present in the signed post.");
     return {...entry,media,photoProof,decoded};
    }catch(error){return {...entry,error:message(error)};}
   }));
   if(current!==generation.current)return;
   setEntries(old=>after?[...old,...decoded.filter(e=>!old.some(o=>o.id===e.id&&o.kind===e.kind))]:decoded);setNext(result.next||null);setLoaded(true);page={entries:decoded,next:result.next||null};
  });
  if(current===generation.current)loading.current=false;
  return page;
 }
 useEffect(()=>{if(!enabled)return;setLoaded(false);setEntries([]);setNext(null);void load();const refresh=()=>{if(document.visibilityState!=="hidden")void load();};const timer=setInterval(()=>setClock(Date.now()),1000);document.addEventListener("visibilitychange",refresh);window.addEventListener("online",refresh);window.addEventListener("porchday:posts-shared",refresh);return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("online",refresh);generation.current++;loading.current=false;window.removeEventListener("porchday:posts-shared",refresh);};},[month,vault.member.id,enabled,owned,content,order]);
 const available=entries.filter(entry=>{const expires=entry.photo?.expires_at||entry.post?.effective_expires_at||entry.post?.expires_at;return !expires||Date.parse(expires)>clock;});
 return {entries:available,next,loaded,busy:action.busy,error:action.error,load};
}
function EntryCardContent({entry,refresh}:{entry:Entry;refresh:()=>void}){
 const vault=useVault(),action=useAction(),[editing,setEditing]=useState(false),[date,setDate]=useState(entry.day),[adding,setAdding]=useState(false);
 if(entry.kind==="post"&&entry.post)return <PostCard row={{...entry.post,author_handle:entry.author_handle}} onChange={refresh} initialContent={entry.decoded}/>;
 return <div>{entry.photo?<PhotoCard photo={entry.photo} onChanged={refresh} header={<ActivityAuthor memberId={entry.author_id} handle={entry.author_handle} date={entry.day} photoDate sharing="Shared photo"/>}/>:<article className="panel independent-photo feed-photo-card"><header className="post-heading"><ActivityAuthor memberId={entry.author_id} handle={entry.author_handle} date={entry.day} photoDate sharing={postAudienceLabel(entry.post!.audience,entry.post!.group_id)}/></header><Alert>{entry.error||action.error}</Alert>{entry.media&&<PhotoGallery inherit sources={[{id:entry.id,parentId:entry.post!.id,header:()=> <PostConversation postId={entry.post!.id} summary/>,discussion:mediaId=> <GalleryConversation postId={entry.post!.id} mediaId={mediaId} onlyPhoto/>,photos:async()=>[{media:entry.media!}]}]}><EncryptedPhoto media={entry.media}/></PhotoGallery>}<p><a href={"/post/"+entry.post!.id}>View post</a></p>{entry.author_id===vault.member.id&&vault.member.status==="active"&&<><Button variant="quiet" onClick={()=>setEditing(true)}>Edit photo date</Button>{entry.media&&!entry.error&&<Button variant="quiet" onClick={()=>setAdding(true)}>Add to album</Button>}</>}</article>}
 {adding&&<AttachmentAlbumPicker mediaId={entry.id} postId={entry.post!.id} day={entry.day} onClose={()=>setAdding(false)} onSaved={refresh}/>}
 {editing&&<Modal title="Edit photo date" onClose={()=>setEditing(false)}><form className="form-stack" onSubmit={e=>{e.preventDefault();void action.runSave(async()=>{await updateAttachmentDate(vault,entry.id,entry.post!.id,date);setEditing(false);refresh();});}}><Field label="Photo date" type="date" min="0001-01-01" max="9999-12-31" required value={date} disabled={action.busy} onChange={e=>setDate(e.target.value)}/><p>This changes where the photo appears in the photo calendar. The post date and audience stay the same.</p><Alert>{action.error}</Alert><Button type="submit" busy={action.busy}>Save date</Button></form></Modal>}
 </div>;
}
function EntryCard({entry,refresh}:{entry:Entry;refresh:()=>void}){
 const kind=entry.kind==='photo'?'photo':'post',id=kind==='photo'?entry.id:entry.post?.id;
 return <PhotoGalleryGroup id={entry.kind+entry.id}>{id?<ReadableFeedItem item={{kind,id}} ready={!entry.error} photo={kind==='photo'}><EntryCardContent entry={entry} refresh={refresh}/></ReadableFeedItem>:<EntryCardContent entry={entry} refresh={refresh}/>}</PhotoGalleryGroup>;
}
export function PhotoFeed({authorFilter,content="photos",publishedPost,onReconciled}:{authorFilter:AuthorFilter;content?:FeedContent;publishedPost?:PublishedPost|null;onReconciled?:()=>void}){
 const vault=useVault();
 const data=usePhotos(undefined,true,false,content,"shared"),sentinel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!data.next||data.busy||data.error||!sentinel.current)return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))void data.load(data.next!);},{rootMargin:`${Math.ceil(innerHeight*6)}px`});observer.observe(sentinel.current);return()=>observer.disconnect();
 },[data.next,data.busy,data.error]);
 const recent=publishedPost&&publishedPost.row.author_id===authorFilter.memberId&&(!publishedPost.row.expires_at||Date.parse(publishedPost.row.expires_at)>Date.now())?publishedPost:null;
 useEffect(()=>{if(recent&&data.entries.some(e=>e.kind==="post"&&e.id===recent.row.id))onReconciled?.();},[recent,data.entries,onReconciled]);
 const recentEntry:Entry|null=recent?{id:recent.row.id,kind:"post",author_id:recent.row.author_id,author_handle:recent.row.author_handle,day:localDay(new Date(recent.row.created_at)),post:recent.row,photo:null,decoded:recent.content}:null;
 const merged=recentEntry?[recentEntry,...data.entries.filter(e=>!(e.kind==="post"&&e.id===recentEntry.id))]:data.entries;
 const visible=merged.filter(e=>matchesAuthor(e,authorFilter)&&(content!=="photos"||e.kind!=="post"));
 function sources(entries:Entry[]):GallerySource[]{return entries.map(entry=>({id:entry.kind+entry.id,parentId:entry.post?.id??entry.photo?.id,header:entry.post?()=> <PostConversation postId={entry.post!.id} summary/>:undefined,discussion:entry.photo?()=> <GalleryConversation photo={entry.photo!}/>:entry.post?mediaId=> <GalleryConversation postId={entry.post!.id} mediaId={mediaId} onlyPhoto/>:undefined,photos:async()=>{
  const expires=entry.photo?.expires_at||entry.post?.effective_expires_at||entry.post?.expires_at;if(expires&&Date.parse(expires)<=Date.now())return [];
  if(entry.kind==='post'&&entry.post){try{const decoded=entry.decoded??await vault.open(entry.post);return (decoded.media??[]).map(media=>({media}));}catch{return [];}}
  return entry.media?[{media:entry.media,photoProof:entry.photoProof}]:[];
 }}));}
 async function morePhotos(cursor:string):Promise<GalleryPage>{const page=await data.load(cursor);if(!page)throw Error('More photos could not be loaded. Try again.');return {sources:sources(page.entries.filter(e=>matchesAuthor(e,authorFilter)&&(content!=="photos"||e.kind!=="post"))),next:page.next};}

 return <PhotoGallery key={content+':'+authorFilter.audience} sources={sources(visible)} next={data.next} loadMore={morePhotos}><Alert>{data.error}</Alert><div className="activity-feed">{visible.map(entry=><EntryCard key={entry.kind+entry.id} entry={entry} refresh={()=>{if(recent?.row.id===entry.id)onReconciled?.();void data.load();}}/>)}</div>{data.busy&&<Loading/>}{data.loaded&&!data.error&&!data.next&&!visible.length&&<Empty icon="photo" title="Nothing in this view"><a href="/share">Share something</a>, or change your filters.</Empty>}<div ref={sentinel}/>{data.next&&<Button busy={data.busy} onClick={()=>data.load(data.next!)}>Load more activity</Button>}</PhotoGallery>;
}
function PhotoMonth({month,authorFilter,content}:{month:Date;authorFilter:AuthorFilter;content:FeedContent}){
 const {ref,near}=useNearViewport<HTMLElement>(true,6);
 const key=localDay(month).slice(0,7),data=usePhotos(key,near,false,content),[selected,setSelected]=useState<string|null>(null);
 const visible=data.entries.filter(e=>matchesAuthor(e,authorFilter));
 const label=month.toLocaleDateString(undefined,{month:"long",year:"numeric"});
 return <section ref={ref} className="panel photo-calendar"><h2>{label}</h2><Alert>{data.error}</Alert>
  <div className="calendar-grid" aria-label={label}>
   {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><div className="calendar-weekday" key={d}>{d}</div>)}
   {monthCells(month.getFullYear(),month.getMonth()).map((day,i)=>{if(!day)return <div className="calendar-outside" key={i}/>;const rows=visible.filter(e=>e.day===day);return <button type="button" className={"calendar-day"+(day===localDay(new Date())?" calendar-today":"")} key={day} aria-label={`${day}: ${rows.length} ${content==="photos"?"photos":"items"}${data.next?", more may be available":""}`} onClick={()=>setSelected(day)}><span className="calendar-day-number">{Number(day.slice(-2))}</span>{rows.find(e=>e.media)?.media&&<EncryptedPhoto media={rows.find(e=>e.media)!.media!} photoProof={rows.find(e=>e.media)!.photoProof} thumbnail/>}{!rows.some(e=>e.media)&&rows.some(e=>e.decoded?.text)&&<span className="calendar-post-preview">{String(rows.find(e=>e.decoded?.text)!.decoded!.text).slice(0,70)}</span>}{rows.length>1&&<span className="calendar-day-count">{rows.length}</span>}</button>;})}
  </div>{data.busy&&<Loading/>}{data.next&&<Button busy={data.busy} onClick={()=>data.load(data.next!)}>Load more in {label}</Button>}
  {selected&&<Modal title={selected} onClose={()=>setSelected(null)}>{visible.filter(e=>e.day===selected).map(entry=><EntryCard key={entry.kind+entry.id} entry={entry} refresh={()=>data.load()}/>)}{!visible.some(e=>e.day===selected)&&<p>Nothing loaded for this day.</p>}{data.next&&<Button busy={data.busy} onClick={()=>data.load(data.next!)}>Load more in this month</Button>}</Modal>}
 </section>;
}
export function PhotoFeedCalendar({authorFilter,content="photos"}:{authorFilter:AuthorFilter;content?:FeedContent}){
 const [anchor,setAnchor]=useState(()=>calendarDate(new Date().getFullYear(),new Date().getMonth())),[count,setCount]=useState(1);
 const {root,capture}=useCalendarScrollAnchor(count);
 function earlier(){capture();setCount(n=>n+1);}
 function move(offset:number){setAnchor(calendarDate(anchor.getFullYear(),anchor.getMonth()+offset));setCount(1);}
 return <><nav className="calendar-month" aria-label="Calendar navigation"><Button onClick={()=>move(-1)} aria-label="Previous month">←</Button><Button onClick={()=>{setAnchor(calendarDate(new Date().getFullYear(),new Date().getMonth()));setCount(1);}}>This month</Button><Button onClick={()=>move(1)} aria-label="Next month">→</Button><label>Jump to month<input type="month" value={localDay(anchor).slice(0,7)} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)){setAnchor(new Date(e.target.value+"-01T12:00:00"));setCount(1);}}}/></label></nav><div className="calendar-earlier"><Button onClick={earlier}>Load earlier month</Button></div><div ref={root}>{Array.from({length:count},(_,i)=>calendarDate(anchor.getFullYear(),anchor.getMonth()-count+1+i)).map(month=><PhotoMonth key={localDay(month)} month={month} authorFilter={authorFilter} content={content}/>)}</div></>;
}
