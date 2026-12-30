import {useEffect,useRef,type RefObject} from 'react';

/** Shared photo/video lightbox dismissal, scroll lock, and focus restoration. */
export function useViewerDialog(dialog:RefObject<HTMLDialogElement|null>,onClose:()=>void,returnFocus?:HTMLElement,enabled=true){
 const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{
  if(!enabled)return;
  const previous=returnFocus??document.activeElement,el=dialog.current!;
  el.showModal();
  const cancel=(event:Event)=>{event.preventDefault();close.current();};
  el.addEventListener('cancel',cancel);
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  return()=>{
   el.removeEventListener('cancel',cancel);el.close();
   document.body.style.overflow=document.querySelector('dialog[open]')?'hidden':overflow==='hidden'?'':overflow;
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[enabled]);
}
