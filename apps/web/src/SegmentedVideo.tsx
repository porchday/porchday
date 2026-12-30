import {createPortal} from 'react-dom';
import {PhotoViewer} from './PhotoViewer';
import {usePhotoGallery} from './PhotoGallery';
import {PostText} from "./PostText";
import {verifyPhotoVideo} from './photo-video';
import type {PhotoProof} from '@porchday/crypto/photos';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {validateVideoManifest} from '@porchday/crypto/video';
import type {EncryptedEnvelope} from '@porchday/crypto';
import {base64ToBytes} from '@porchday/crypto';
import type {MediaPayload} from './api';
import {useVault} from './vault';
import {Alert,Button,Icon} from './ui';
import {Tags} from './PeopleTags';
import {validatedPhoto} from './photo-safety';
import {registerVideoPlayback} from './video-playback';
export function SegmentedVideo({media,thumbnail=false,photoProof,viewer=false,onExpand,onAvailability}:{media:MediaPayload;thumbnail?:boolean;photoProof?:PhotoProof;viewer?:boolean;onExpand?:(trigger:HTMLElement)=>void;onAvailability?:(available:boolean)=>void}){
 const gallery=usePhotoGallery();
 const vault=useVault(),[url,setURL]=useState(''),[poster,setPoster]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),active=useRef<AbortController|null>(null);
 const videoRef=useRef<HTMLVideoElement>(null),frameRef=useRef<HTMLDivElement>(null),[paused,setPaused]=useState(true),[fullscreen,setFullscreen]=useState(false);
 const inlineSlot=useRef<HTMLDivElement>(null),dialogSlot=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null),returnFocus=useRef<HTMLElement|undefined>(undefined);
 const [host]=useState(()=>document.createElement('div'));
 useLayoutEffect(()=>{host.className='video-player-host';(fullscreen?dialogSlot.current:inlineSlot.current)?.append(host);},[fullscreen,host]);


 const stop=()=>{active.current?.abort();active.current=null;setURL('');setBusy(false);setPaused(true);};
 useEffect(()=>{stop();setError('');const hidden=()=>{if(document.visibilityState!=='visible')stop();};document.addEventListener('visibilitychange',hidden);return()=>{active.current?.abort();document.removeEventListener('visibilitychange',hidden);};},[media.id]);
 useEffect(()=>{setPoster('');let closed=false,preview='';if((!media.posterExpiresAt||Date.parse(media.posterExpiresAt)>Date.now())&&media.poster&&media.poster.length<=100000){void validatedPhoto(base64ToBytes(media.poster)).then(value=>{if(!closed){preview=URL.createObjectURL(value.blob);setPoster(preview);}}).catch(()=>{});}return()=>{closed=true;URL.revokeObjectURL(preview);};},[media.id,media.poster]);
 async function play(){
  stop();const abort=new AbortController();active.current=abort;setBusy(true);setError('');
  try{
   const response=await fetch(`/api/v1/media/${media.id}/bytes`,{credentials:'same-origin',cache:'no-store',signal:abort.signal});if(!response.ok)throw Error('This video is no longer available.');
   const envelope=await response.json() as EncryptedEnvelope,content=await vault.open({id:media.id,envelope});abort.signal.throwIfAborted();
   if(envelope.context.kind!=='media'||content.mime!=='video/mp4')throw Error('This video has invalid metadata.');
   if(media.videoVersion===3&&!photoProof)throw Error('Video owner proof is missing.');
   const manifest=media.videoVersion===3?await verifyPhotoVideo(photoProof!,content.video):validateVideoManifest(content.video),playback=await registerVideoPlayback(media.id,manifest,envelope.context.expiresAt,abort.signal);
   let expiry=envelope.context.expiresAt?Date.parse(envelope.context.expiresAt):Infinity;
   const access=async()=>{try{const current=await fetch(`/api/v1/videos/${media.id}/access`,{credentials:'same-origin',cache:'no-store',signal:abort.signal});if(!current.ok)throw Error('This video is no longer available.');const result=await current.json();if(result.expiresAt)expiry=Math.min(expiry,Date.parse(result.expiresAt));if(expiry<=Date.now())throw Error('This video has expired.');}catch(e){if(!abort.signal.aborted){setError((e as Error).message);stop();}}};
   await access();abort.signal.throwIfAborted();const interval=setInterval(()=>{void access();},15000),timer=setInterval(()=>{if(expiry<=Date.now()){setError('This video has expired.');stop();}},1000);
   abort.signal.addEventListener('abort',()=>{clearInterval(interval);clearInterval(timer);playback.close();},{once:true});
   setURL(playback.url);
  }catch(e){if(!abort.signal.aborted)setError((e as Error).message);abort.abort();}finally{if(active.current===abort)setBusy(false);}
 }
 async function resume(){
  if(!url){await play();return;}
  const video=videoRef.current;if(!video)return;
  if(video.ended)video.currentTime=0;
  try{await video.play();}catch{setPaused(true);}
 }
 useEffect(()=>{onAvailability?.(!!(poster||url)&&!error);},[poster,url,error,onAvailability]);
 function expand(trigger:HTMLElement){if(onExpand){onExpand(trigger);return;}if(gallery(media,photoProof,trigger)){stop();return;}returnFocus.current=trigger;setFullscreen(true);}
 const ratio=Number.isFinite(media.width)&&Number.isFinite(media.height)&&media.width>0&&media.height>0?media.width/media.height:16/9;
 const player=<div ref={frameRef} className="video-frame" style={{'--video-ratio':ratio,aspectRatio:Math.max(1,ratio)} as React.CSSProperties}>
   {url?<video ref={videoRef} src={url} onPlay={()=>setPaused(false)} onPause={()=>setPaused(true)} onEnded={()=>setPaused(true)} controls autoPlay playsInline preload="metadata" poster={poster||undefined} aria-label={media.alt||'Shared video'} onError={()=>{setError('This video could not be streamed. Check your connection and try again.');stop();}}/>:poster?<img draggable={false} src={poster} alt={media.alt||'Video preview'}/>:<div className="video-placeholder">Video preview</div>}
  {(!url||paused)&&<div className="video-actions"><Button className="video-play" aria-label={busy?'Opening video…':thumbnail?'Video':'Play video'} aria-busy={busy||undefined} disabled={busy||thumbnail} onClick={()=>void resume()}>{busy?<span className="spinner" aria-hidden="true"/>:<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M8 4 20 12 8 20Z" fill="currentColor"/></svg>}</Button>{Boolean(media.duration)&&<span className="video-duration">{Math.floor(media.duration!/60)}:{String(Math.floor(media.duration!%60)).padStart(2,'0')}</span>}</div>}
   {!thumbnail&&(!viewer||onExpand)&&<button hidden={fullscreen} type="button" className="video-expand" aria-label="Expand video" onClick={event=>expand(event.currentTarget)}>⛶</button>}
  </div>;
 return <figure className={'photo-figure video-figure'+(thumbnail?' video-thumbnail':'')+(viewer?' gallery-video':'')}>
  {!thumbnail&&!viewer&&media.alt&&<figcaption><p className="post-text"><PostText text={media.alt} tags={media.tags}/></p></figcaption>}
  <div ref={inlineSlot} className="video-inline-slot"/>
  {createPortal(player,host)}
  <Alert>{error}</Alert>{!thumbnail&&!viewer&&<Tags value={media.tags}/> }
  {fullscreen&&<PhotoViewer src="" video dimensions={media} alt={media.alt||''} onClose={()=>setFullscreen(false)} returnFocus={returnFocus.current}><div ref={dialogSlot} className="video-viewer-content"/></PhotoViewer>}
 </figure>;
}
