import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {base64ToBytes,canonicalJson,type EncryptedEnvelope} from '@porchday/crypto';
import {verifyPhotoBytes,type PhotoProof} from '@porchday/crypto/photos';
import type {MediaPayload} from './api';
import {useVault} from './vault';
import {PhotoViewer} from './PhotoViewer';
import {VerticalPhotoGallery} from './VerticalPhotoGallery';
import {FullscreenPhotoGallery} from './FullscreenPhotoGallery';
import {useNearViewport} from './near-viewport';
import {photoCache} from './photo-cache';
import {SegmentedVideo} from './SegmentedVideo';
import {validatedMedia} from './video';

export type GalleryPhoto={media:MediaPayload;photoProof?:PhotoProof};
export type GallerySource={id:string;parentId?:string;photos:()=>Promise<GalleryPhoto[]>;header?:()=>React.ReactNode;discussion?:(mediaId:string)=>React.ReactNode};
export type GalleryPage={sources:GallerySource[];next:string|null};
const Gallery=createContext<((media:MediaPayload,source?:string,photoProof?:PhotoProof,trigger?:HTMLElement,mode?:'post'|'carousel')=>boolean)|null>(null);
const Group=createContext<string|undefined>(undefined);
export function PhotoGalleryGroup({id,children}:{id:string;children:React.ReactNode}){return <Group.Provider value={id}>{children}</Group.Provider>;}
export function usePhotoGallery(){const open=useContext(Gallery),group=useContext(Group);return (media:MediaPayload,photoProof?:PhotoProof,trigger?:HTMLElement,mode:'post'|'carousel'='carousel')=>open?.(media,group,photoProof,trigger,mode)??false;}
export function PhotoGallery({sources,next=null,loadMore,inherit=false,children}:{sources:GallerySource[];next?:string|null;loadMore?:(cursor:string)=>Promise<GalleryPage>;inherit?:boolean;children:React.ReactNode}){
 const parent=useContext(Gallery);
 return inherit&&parent?<>{children}</>:<Group.Provider value={undefined}><GalleryController sources={sources} next={next} loadMore={loadMore}>{children}</GalleryController></Group.Provider>;
}
function GalleryController({sources,next,loadMore,children}:{sources:GallerySource[];next:string|null;loadMore?: (cursor:string)=>Promise<GalleryPage>;children:React.ReactNode}){
 const [selection,setSelection]=useState<{source:string;photo:GalleryPhoto;trigger?:HTMLElement;sources:GallerySource[];next:string|null}|null>(null);
 const [fullscreen,setFullscreen]=useState<typeof selection>(null);
 const close=()=>setSelection(null);

 const open=(media:MediaPayload,source?:string,photoProof?:PhotoProof,trigger?:HTMLElement,mode:'post'|'carousel'='carousel')=>{const id=source??sources[0]?.id;if(!id||!sources.some(row=>row.id===id))return false;(mode==='post'?setSelection:setFullscreen)({source:id,photo:{media,photoProof},trigger,sources:sources.find(s=>s.id===id)?.header?sources.filter(s=>s.id===id):[...sources],next:sources.find(s=>s.id===id)?.header?null:next});return true;};
 return <Gallery.Provider value={open}>{children}{selection&&<VerticalPhotoGallery initial={selection} loadMore={loadMore} onClose={close} onOpenPhoto={(photo,source,trigger)=>setFullscreen({...selection,photo,source,trigger})}/>} {fullscreen&&<FullscreenPhotoGallery key={fullscreen.photo.media.id} initial={fullscreen} loadMore={loadMore} onClose={()=>setFullscreen(null)}/>}</Gallery.Provider>;
}
export function GalleryImage(props:React.ComponentProps<typeof GalleryImageContent>){
 if(props.photo.media.videoVersion===2||props.photo.media.videoVersion===3){const {photo,onAvailability,...controls}=props;return <PhotoViewer src="" video dimensions={photo.media} photoKey={photo.media.id} alt={photo.media.alt||""} {...controls}><SegmentedVideo key={photo.media.id} media={photo.media} photoProof={photo.photoProof} viewer onAvailability={onAvailability} onExpand={controls.inline?controls.onOpen:undefined}/></PhotoViewer>;}
 return <GalleryImageContent {...props}/>;
}
function GalleryImageContent({photo,onAvailability,...controls}:{photo:GalleryPhoto;onAvailability?:(available:boolean)=>void;inline?:boolean;onOpen?:(trigger:HTMLElement)=>void;onPrevious?:()=>void;onNext?:()=>void;onSwipeNext?:()=>void;busy?:boolean;previousDisabled?:boolean;nextDisabled?:boolean;returnFocus?:HTMLElement;onClose:()=>void;notice?:string}){
 const {ref,near:visible}=useNearViewport<HTMLDivElement>(false,1,3);const near=!controls.inline||visible;
 const vault=useVault(),scope=vault.member.id+':'+vault.device.id+':'+vault.keys.map(key=>key.getFingerprint()).sort().join(',');
 const priorScope=useRef(scope);useEffect(()=>{if(priorScope.current!==scope)controls.onClose();priorScope.current=scope;},[scope]);
 const [opened,setOpened]=useState<{id:string;url:string}|null>(null),[error,setError]=useState('');
 const url=opened?.id===photo.media.id?opened.url:'';
 useEffect(()=>{
  setOpened(null);setError('');if(!near)return;
  let alive=true,objectUrl='',timer:ReturnType<typeof setTimeout>|undefined;const controller=new AbortController(),{media,photoProof}=photo;
  const key=canonicalJson({scope,id:media.id,mime:media.mime,width:media.width,height:media.height,proof:photoProof??null});
  const read=async(method='GET')=>{const r=await fetch(`/api/v1/media/${media.id}/bytes`,{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});if(!r.ok)throw Error('This photo is no longer available.');return r;};
  void photoCache.read(key,async()=>{await read('HEAD');},async()=>{
   const envelope=await(await read()).json() as EncryptedEnvelope,payload=await vault.open({id:media.id,envelope});
   if(payload.mime!==media.mime||typeof payload.bytes!=='string')throw Error('Unsupported photo format.');
   const bytes=base64ToBytes(payload.bytes);if(photoProof)await verifyPhotoBytes(photoProof,bytes);
   const decoded=await validatedMedia(bytes,media.mime);if(decoded.width!==media.width||decoded.height!==media.height)throw Error('Photo dimensions did not match its signed metadata.');
   return {...decoded,parentId:envelope.context.parentId,expiresAt:envelope.context.expiresAt?Date.parse(envelope.context.expiresAt):null};
  }).then(value=>{
   if(!alive)return;
   const expire=()=>{if(!alive||value.expiresAt===null)return;const left=value.expiresAt-Date.now();if(!Number.isFinite(left)||left<=0){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';setOpened(null);setError('This photo expired.');}else timer=setTimeout(expire,Math.min(left,2147483647));};
   if(value.expiresAt!==null&&value.expiresAt<=Date.now())throw Error('This photo expired.');objectUrl=URL.createObjectURL(value.blob);setOpened({id:media.id,url:objectUrl});expire();
  }).catch(e=>{if(alive)setError(e instanceof Error?e.message:'Unable to open photo.');});
  return()=>{alive=false;controller.abort();if(timer)clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[photo.media.id,scope,near]);
 const availability=useRef(onAvailability);availability.current=onAvailability;useEffect(()=>{availability.current?.(!!url&&!error);},[url,error]);
 return <div ref={ref} className="gallery-image"><PhotoViewer video={photo.media.mime.startsWith("video/")} dimensions={photo.media} photoKey={photo.media.id} src={url} alt={photo.media.alt||''} {...controls} notice={error||controls.notice||(!url?'Opening media…':'')}>{photo.media.mime.startsWith('video/')&&url&&<video className="gallery-legacy-video" src={url} controls playsInline preload="metadata" aria-label={photo.media.alt||'Shared video'}/>}</PhotoViewer>{error&&<p role="status">{error}</p>}</div>;
}
