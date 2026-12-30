import React,{useEffect,useRef,useState} from 'react';
import {GalleryImage,type GalleryPhoto,type GallerySource,type GalleryPage} from './PhotoGallery';
import {subscribePhotos} from './photo-cache';
type Selection={source:string;photo:GalleryPhoto;trigger?:HTMLElement;sources:GallerySource[];next:string|null};
export function FullscreenPhotoGallery({initial,loadMore,onClose}:{initial:Selection;loadMore?:(cursor:string)=>Promise<GalleryPage>;onClose:()=>void}){
 const [current,setCurrent]=useState({source:initial.source,photo:initial.photo}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[end,setEnd]=useState<1|-1|null>(null);
 const alive=useRef(true),moving=useRef(false),list=useRef([...initial.sources]),cursor=useRef(initial.next),resolved=useRef(new Map<string,GalleryPhoto[]>());
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>subscribePhotos(target=>{const parent=list.current.find(s=>s.id===current.source)?.parentId??current.source;if(!target||('mediaId' in target?target.mediaId===current.photo.media.id:target.parentId===parent))onClose();}),[current,onClose]);
 async function move(direction:1|-1,closeAtEnd=false){
  if(moving.current)return;moving.current=true;setBusy(true);setError('');setEnd(null);
  try{let sourceIndex=list.current.findIndex(s=>s.id===current.source),first=true;
   while(sourceIndex>=0){
    if(sourceIndex>=list.current.length){const after=cursor.current;if(direction<0||!after||!loadMore)break;const page=await loadMore(after);if(!alive.current)return;if(page.next===after)throw Error('More photos could not be loaded. Try again.');cursor.current=page.next;list.current.push(...page.sources.filter(s=>!list.current.some(old=>old.id===s.id)));if(sourceIndex>=list.current.length&&!page.next)break;continue;}
    const source=list.current[sourceIndex],photos=resolved.current.get(source.id)??(await source.photos());if(!alive.current)return;resolved.current.set(source.id,photos);
    const index=first?photos.findIndex(p=>p.media.id===current.photo.media.id)+direction:direction===1?0:photos.length-1;
    if(index>=0&&index<photos.length){setCurrent({source:source.id,photo:photos[index]});return;}first=false;sourceIndex+=direction;
   }if(closeAtEnd&&direction===1){onClose();return;}setEnd(direction);
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Unable to load the next photo.');}finally{if(alive.current){moving.current=false;setBusy(false);}}
 }
 return <GalleryImage photo={current.photo} returnFocus={initial.trigger} onClose={onClose} onPrevious={()=>void move(-1)} onNext={()=>void move(1)} onSwipeNext={()=>void move(1,true)} busy={busy} notice={error||(end===1?'No more media.':end===-1?'This is the first item.':'')} previousDisabled={end===-1} nextDisabled={end===1}/>;
}
