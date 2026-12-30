import {useViewerDialog} from "./useViewerDialog";
import React, {useEffect,useLayoutEffect,useId,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Icon} from "./ui";
export const clampPhotoZoom=(value:number)=>Math.max(1,Math.min(6,value));
export function PhotoViewer({video=false,children,src,alt,onClose,onPrevious,onNext,onSwipeNext,busy=false,notice="",previousDisabled=false,nextDisabled=false,photoKey=src,returnFocus,inline=false,dimensions,onOpen}:{video?:boolean;children?:React.ReactNode;src:string;alt:string;onClose:()=>void;onPrevious?:()=>void;onNext?:()=>void;onSwipeNext?:()=>void;busy?:boolean;notice?:string;previousDisabled?:boolean;nextDisabled?:boolean;photoKey?:string;returnFocus?:HTMLElement;inline?:boolean;dimensions?:{width:number;height:number};onOpen?:(trigger:HTMLElement)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),stage=useRef<HTMLDivElement>(null),content=useRef<HTMLDivElement>(null),caption=useRef<HTMLDivElement>(null),captionText=useRef<HTMLParagraphElement>(null);
 const captionId=useId();
 const [expanded,setExpanded]=useState(false),[truncated,setTruncated]=useState(false),[preview,setPreview]=useState(alt);
 const [natural,setNatural]=useState<{width:number;height:number}|null>(null);
 const [fitted,setFitted]=useState<{width:number;height:number}|null>(null);
 useLayoutEffect(()=>{const image=stage.current?.querySelector("img");setNatural(video&&dimensions?dimensions:image?.complete&&image.naturalWidth?{width:image.naturalWidth,height:image.naturalHeight}:null);setFitted(null);},[src,video,dimensions?.width,dimensions?.height]);
 useLayoutEffect(()=>{setExpanded(false);},[photoKey]);
 useLayoutEffect(()=>{
  const text=captionText.current,slot=caption.current;if(!text||!slot||expanded)return;
  const measure=()=>{
   const probe=text.cloneNode(false) as HTMLParagraphElement;probe.removeAttribute("id");probe.setAttribute("aria-hidden","true");
   Object.assign(probe.style,{position:"absolute",visibility:"hidden",pointerEvents:"none",width:text.clientWidth+"px",height:"auto",maxHeight:"none",overflow:"visible"});text.parentElement!.append(probe);
   const limit=parseFloat(getComputedStyle(text).lineHeight)*2+1;probe.textContent=alt;
   if(probe.getBoundingClientRect().height<=limit){setPreview(alt);setTruncated(false);}
   else{const suffix=document.createElement("button");suffix.type="button";suffix.className="photo-viewer-caption-toggle";suffix.tabIndex=-1;suffix.textContent="...more";const chars=Array.from(alt);let low=0,high=chars.length;while(low<high){const mid=Math.ceil((low+high)/2);probe.replaceChildren(document.createTextNode(chars.slice(0,mid).join("").trimEnd()+" "),suffix);if(Math.max(probe.getBoundingClientRect().height,suffix.getBoundingClientRect().bottom-probe.getBoundingClientRect().top)<=limit)low=mid;else high=mid-1;}setPreview(chars.slice(0,low).join("").trimEnd());setTruncated(true);}
   probe.remove();
  };
  const observer=new ResizeObserver(measure);observer.observe(slot);measure();return()=>observer.disconnect();
 },[alt,expanded]);
 useEffect(()=>{
  const container=content.current;if(!container||!natural)return;
  const fit=()=>{const width=container.clientWidth,height=Math.max(0,container.clientHeight-(caption.current?.getBoundingClientRect().height||0));const factor=Math.min(width/natural.width,height/natural.height);const next={width:natural.width*factor,height:natural.height*factor};setFitted(old=>old&&Math.abs(old.width-next.width)<.5&&Math.abs(old.height-next.height)<.5?old:next);};
  const observer=new ResizeObserver(fit);observer.observe(container);if(caption.current)observer.observe(caption.current);fit();return()=>observer.disconnect();
 },[natural,alt]);
 const [scale,setScale]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const pointers=useRef(new Map<number,{x:number;y:number}>());
 const swipe=useRef<{id:number;x:number;y:number;at:number}|null>(null);
 useEffect(()=>{setScale(1);setPan({x:0,y:0});pointers.current.clear();swipe.current=null;},[photoKey]);
 function zoom(value:number){const next=clampPhotoZoom(value);setScale(next);if(next===1)setPan({x:0,y:0});}
 useViewerDialog(dialog,onClose,returnFocus,!inline);
 useEffect(()=>{if(inline||video)return;const el=stage.current!;const wheel=(e:WheelEvent)=>{e.preventDefault();setScale(old=>{const next=clampPhotoZoom(old*Math.exp(-e.deltaY*.002));if(next===1)setPan({x:0,y:0});return next;});};el.addEventListener("wheel",wheel,{passive:false});return()=>el.removeEventListener("wheel",wheel);},[inline,video]);
 const Container=inline?"section":"dialog";
 const view=<Container ref={dialog as React.Ref<any>} className={"photo-viewer"+(inline?" photo-viewer-inline":"")} style={inline?{"--photo-aspect":(dimensions||natural)?(dimensions||natural)!.width/(dimensions||natural)!.height:1} as React.CSSProperties:undefined} aria-label={inline?(video?"Video":"Photo"):(video?"Video viewer":"Photo viewer")} onKeyDown={e=>{if(video&&(e.target as HTMLElement).tagName==="VIDEO"&&["ArrowLeft","ArrowRight"].includes(e.key))return;if(e.key==="Escape"&&expanded){e.preventDefault();e.stopPropagation();setExpanded(false);return;}if(scale===1&&!busy&&e.key==="ArrowLeft"&&!previousDisabled){e.preventDefault();onPrevious?.();}if(scale===1&&!busy&&e.key==="ArrowRight"&&!nextDisabled){e.preventDefault();onNext?.();}if(!video&&(e.key==="+"||e.key==="=")){e.preventDefault();zoom(scale+.5);}if(!video&&e.key==="-"){e.preventDefault();zoom(scale-.5);}if(!video&&e.key==="0"){e.preventDefault();zoom(1);}}}>
  {!inline&&<div className="photo-viewer-toolbar"><button type="button" className="icon-button" aria-label={video?"Close video viewer":"Close photo viewer"} onClick={onClose}><Icon name="close"/></button>{!video&&<div><button type="button" aria-label="Zoom out" disabled={scale===1} onClick={()=>zoom(scale-.5)}>−</button><button type="button" onClick={()=>zoom(1)} aria-label="Reset photo zoom">{Math.round(scale*100)}%</button><button type="button" aria-label="Zoom in" disabled={scale===6} onClick={()=>zoom(scale+.5)}>+</button></div>}</div>}
  <div ref={content} className="photo-viewer-content"><div ref={stage} className="photo-viewer-stage" role={inline&&onOpen?"button":undefined} tabIndex={inline&&onOpen?0:undefined} aria-label={inline&&onOpen?"Open photo fullscreen":undefined} onClick={event=>{if(inline&&src)onOpen?.(event.currentTarget);}} onKeyDown={event=>{if(inline&&src&&onOpen&&["Enter"," "].includes(event.key)){event.preventDefault();event.stopPropagation();onOpen(event.currentTarget);}}} style={fitted?{width:fitted.width,height:fitted.height}:undefined} onDoubleClick={()=>{if(!inline&&!video)zoom(scale===1?2:1);}} onPointerDown={e=>{if(inline||(video&&((e.target as HTMLElement).closest("button")||e.clientY>e.currentTarget.getBoundingClientRect().bottom-48)))return;if(e.pointerType==="mouse"&&e.button!==0)return;if(!video)e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});swipe.current=pointers.current.size===1&&scale===1&&!busy?{id:e.pointerId,x:e.clientX,y:e.clientY,at:Date.now()}:null;}} onPointerMove={e=>{
   const old=pointers.current.get(e.pointerId);if(!old)return;const before=[...pointers.current.values()];pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const after=[...pointers.current.values()];
   if(!video&&before.length===2){const distance=(p:{x:number;y:number}[])=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);const d=distance(before);if(d>0)zoom(scale*distance(after)/d);}
   else if(scale>1){const width=e.currentTarget.clientWidth,height=e.currentTarget.clientHeight,x=e.clientX,y=e.clientY;setPan(p=>({x:Math.max(-width*(scale-1)/2,Math.min(width*(scale-1)/2,p.x+x-old.x)),y:Math.max(-height*(scale-1)/2,Math.min(height*(scale-1)/2,p.y+y-old.y))}));}
  }} onPointerUp={e=>{const start=swipe.current;swipe.current=null;pointers.current.delete(e.pointerId);if(!start||start.id!==e.pointerId||scale!==1||busy)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>=60&&Math.abs(dx)>Math.abs(dy)*1.5&&Date.now()-start.at<1200){if(dx<0){if(onSwipeNext)onSwipeNext();else if(!nextDisabled)onNext?.();}if(dx>0&&!previousDisabled)onPrevious?.();}}} onPointerCancel={e=>{swipe.current=null;pointers.current.delete(e.pointerId);}} onLostPointerCapture={e=>{swipe.current=null;pointers.current.delete(e.pointerId);}}>
   {children}{!video&&src&&<img key={src} src={src} alt={alt||"Shared photo"} onLoad={event=>{const image=event.currentTarget;setNatural({width:image.naturalWidth,height:image.naturalHeight});}} draggable={false} style={{transform:`translate(${pan.x}px, ${pan.y}px) scale(${scale})`}}/>}
  </div><div ref={caption} className="photo-viewer-caption-slot" style={fitted?{width:fitted.width}:undefined}><div className={"photo-viewer-caption-panel"+(expanded?" is-expanded":"")}><p ref={captionText} id={captionId} className="photo-viewer-caption">{(expanded?alt:preview)+((truncated||expanded)?" ":"")}{(truncated||expanded)&&<><button type="button" className="photo-viewer-caption-toggle" aria-label={expanded?"Read less":"Read more"} aria-expanded={expanded} aria-controls={captionId} onClick={()=>setExpanded(value=>!value)}>{expanded?"less":"...more"}</button></>}</p></div></div></div>{(onPrevious||onNext)&&<nav className="photo-viewer-navigation" aria-label="Media navigation"><button type="button" onClick={onPrevious} disabled={busy||previousDisabled||!onPrevious} aria-label="Previous media">←</button><button type="button" onClick={onNext} disabled={busy||nextDisabled||!onNext} aria-label="Next media">→</button></nav>}{(busy||notice)&&<p className="photo-viewer-notice" role="status">{busy?"Finding media…":notice}</p>}
 </Container>;return inline?view:createPortal(view,document.body);
}
