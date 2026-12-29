import React,{useId} from 'react';
import {Button} from './ui';
/** Shared post/photo composer: the submit control stays inside the input boundary. */
export function CommentInput({label,value,onChange,reply=false,busy=false,inputRef,submitLabel}:{label:string;value:string;onChange:(value:string)=>void;reply?:boolean;busy?:boolean;inputRef?:React.Ref<HTMLTextAreaElement>;submitLabel:string}){
 const id=useId();
 return <div className="comment-input"><label className="sr-only" htmlFor={id}>{label}</label><textarea id={id} ref={inputRef} data-diagnostic-input="social-text" value={value} onChange={event=>onChange(event.target.value)} disabled={busy} maxLength={5000} rows={2} placeholder={reply?'Write a reply… Mention someone with @name.':'Write a comment… Mention someone with @name.'} required/><div className="comment-input-actions"><Button variant="primary compact" type="submit" disabled={!value.trim()} busy={busy}>{submitLabel}</Button></div></div>;
}
