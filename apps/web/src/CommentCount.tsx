import React from 'react';
export function CommentCount({count=0}:{count?:number}){
 return <span>{count?`${count} ${count===1?'comment':'comments'}`:'Comment'}</span>;
}
