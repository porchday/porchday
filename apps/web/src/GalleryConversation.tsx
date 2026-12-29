import React,{useEffect,useState} from 'react';
import {get,message} from './api';
import {useVault} from './vault';
import {openPhoto,type PhotoRow} from './photo-record';
import {PhotoInteractions,type PhotoConversationTarget} from './PhotoInteractions';
import {PostConversation} from './PostConversation';
/** A photo's own audience can differ from its source post's audience. */
export function GalleryConversation({postId,mediaId,photo:provided,onlyPhoto=false}:{postId?:string;mediaId?:string;photo?:PhotoRow;onlyPhoto?:boolean}){
 const vault=useVault();
 const [attachment,setAttachment]=useState<PhotoConversationTarget|null>(null);
 const [photo,setPhoto]=useState<PhotoRow|null>(provided??null),[loaded,setLoaded]=useState(!!provided),[error,setError]=useState(''),[tab,setTab]=useState<'photo'|'post'>('photo'),[attempt,setAttempt]=useState(0),[sourcePost,setSourcePost]=useState<string>();
 useEffect(()=>{if(!provided?.source_post_id)return;let alive=true;void get('/posts/'+provided.source_post_id).then(result=>{if(alive&&result.post?.id===provided.source_post_id)setSourcePost(provided.source_post_id!);}).catch(()=>{});return()=>{alive=false;};},[provided?.source_post_id,vault.member.id,vault.device.id]);
 useEffect(()=>{if(provided||!mediaId||!postId)return;let alive=true;setLoaded(false);setPhoto(null);setError('');void(async()=>{try{const result=await get('/media/'+mediaId+'/photo-conversation');const target=result.attachment as PhotoConversationTarget|undefined;if(target){if(target.id!==mediaId||target.attachment?.postId!==postId)throw Error('Photo source did not match.');if(alive)setAttachment(target);}const row=result.photo as PhotoRow|null;if(row){if(row.source_media_id!==mediaId||row.source_post_id!==postId)throw Error('Photo source did not match.');let verified=false;for(const grant of row.grants){try{await openPhoto(vault,row,grant);verified=true;break;}catch{}}if(!verified)throw Error('This photo conversation could not be opened.');if(alive)setPhoto(row);}if(alive)setLoaded(true);}catch(e){if(alive){setError(message(e));setLoaded(true);}}})();return()=>{alive=false;};},[mediaId,postId,provided,vault.member.id,vault.device.id,attempt]);
 const parent=onlyPhoto?undefined:postId??sourcePost;
 return <section aria-label="Gallery conversations">
 {photo&&parent&&<div className="gallery-conversation-tabs" aria-label="Conversation target"><button type="button" aria-pressed={tab==='photo'} onClick={()=>setTab('photo')}>This photo</button><button type="button" aria-pressed={tab==='post'} onClick={()=>setTab('post')}>Whole post</button></div>}
 {!loaded&&<p role="status">Loading photo conversation…</p>}{error&&<p role="status">{error} <button type="button" onClick={()=>setAttempt(n=>n+1)}>Try again</button></p>}
 {photo&&<div hidden={!!parent&&tab!=='photo'}><PhotoInteractions photo={photo} notifyChanges/></div>}
 {attachment&&(!photo?<PhotoInteractions photo={attachment} notifyChanges/>:<details><summary>Photo discussion in this post</summary><PhotoInteractions photo={attachment} notifyChanges/></details>)}
 {parent&&<div hidden={!!photo&&tab!=='post'}><PostConversation postId={parent}/></div>}
 </section>;
}
