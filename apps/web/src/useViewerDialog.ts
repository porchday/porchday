import {lockViewerScroll,trackVisualViewport} from "./viewport";
import {useEffect,useRef,type RefObject} from 'react';

/** Shared photo/video lightbox dismissal, scroll lock, and focus restoration. */
export function useViewerDialog(dialog:RefObject<HTMLDialogElement|null>,onClose:()=>void,returnFocus?:HTMLElement,enabled=true){
 const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{
  if(!enabled)return;
  const previous=returnFocus??document.activeElement,el=dialog.current!;
  const stopViewport=trackVisualViewport(),unlock=lockViewerScroll();
  el.showModal();
  const cancel=(event:Event)=>{event.preventDefault();close.current();};
  el.addEventListener('cancel',cancel);
  return()=>{
   el.removeEventListener('cancel',cancel);el.close();
   unlock();stopViewport();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[enabled]);
}
