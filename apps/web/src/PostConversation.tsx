import {CommentCount} from './CommentCount';
import {ActivityAuthor,postAudienceLabel} from "./ActivityAuthor";
import {PostText} from "./PostText";
import React,{useEffect,useRef,useState} from 'react';
import {get,accessLost,type Content,type SocialObject,type Json} from './api';
import {useVault} from './vault';
import {Reactions,Comments} from './Social';
import {Alert,Icon,useAction} from './ui';
import {invalidatePhotos} from './photo-cache';
/** Post attachments retain their post's existing conversation and authorization. */
export function PostConversation({postId,summary=false}:{postId:string;summary?:boolean}){
 const vault=useVault(),action=useAction(),generation=useRef(0);
 const [data,setData]=useState<{details:Json;row:SocialObject;content:Content}|null>(null),[expanded,setExpanded]=useState(false),[fullText,setFullText]=useState(false);
 async function load(){const current=++generation.current;try{const details=await get('/posts/'+postId),row=details.post as SocialObject;if(row?.id!==postId)throw Error('This post is no longer available.');const deadline=row.effective_expires_at||row.expires_at;if(deadline&&Date.parse(deadline)<=Date.now())throw Error('This post has expired.');const content=await vault.open(row);if(current===generation.current)setData({details,row,content});}catch(error){if(current===generation.current){setData(null);if(accessLost(error))invalidatePhotos({parentId:postId});}throw error;}}
 async function refresh(){await load();window.dispatchEvent(new CustomEvent("porchday:conversation-changed",{detail:{kind:"post",id:postId}}));}
 useEffect(()=>{setData(null);setExpanded(false);void action.run(load);return()=>{generation.current++;};},[postId,vault.member.id,vault.device.id]);
 useEffect(()=>{const deadline=data?.row.effective_expires_at||data?.row.expires_at;if(!deadline)return;const check=()=>{if(Date.parse(deadline)<=Date.now()){setData(null);invalidatePhotos({parentId:postId});}};check();const timer=setInterval(check,1000);return()=>clearInterval(timer);},[data?.row.effective_expires_at,data?.row.expires_at,postId]);
 return <section aria-label="Post comments and reactions">{!summary&&<span className="small-copy">On this post</span>}<Alert>{action.error}</Alert>{data?<>{summary&&<><ActivityAuthor memberId={data.row.author_id} handle={data.row.author_handle} date={data.row.created_at} sharing={postAudienceLabel(data.row.audience,data.row.group_id)}/><p className="gallery-post-text"><PostText text={fullText?String(data.content.text||''):String(data.content.text||'').slice(0,240)} tags={data.content.tags}/>{String(data.content.text||'').length>240&&<button className="text-button" type="button" aria-expanded={fullText} onClick={()=>setFullText(!fullText)}>{fullText?' less':' ...more'}</button>}</p></>}<div className="post-actions"><Reactions target={data.row} payload={data.content} reactions={data.details.reactions||[]} reload={refresh}/><button type="button" className="text-button comment-toggle" aria-expanded={expanded} onClick={()=>{setExpanded(!expanded);if(!expanded)void action.run(load);}}><Icon name="comment" size={18}/><CommentCount count={data.details.comments?.length??0}/></button></div>{expanded&&<Comments postRow={data.row} details={data.details} onChange={refresh}/>}</>:!action.error&&<p role="status">Loading conversation…</p>}</section>;
}
