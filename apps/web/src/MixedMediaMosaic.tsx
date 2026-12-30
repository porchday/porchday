import React from 'react';
import type {MediaPayload} from './api';

/** Reuse the established bounded mosaic for mixed media; retain every attachment. */
export function MixedMediaMosaic({media,render}:{media:MediaPayload[];render:(item:MediaPayload,index:number)=>React.ReactNode}){
 const groups=[];
 for(let offset=0;offset<media.length;offset+=5){
  const items=media.slice(offset,offset+5),first=items[0];
  const orientation=first.height>first.width?'portrait':'landscape';
  groups.push(<div key={offset} className={`post-photos post-mosaic post-mixed-mosaic mosaic-${items.length} mosaic-${orientation}`}>
   {items.map((item,i)=><div key={item.id} className="post-mosaic-tile">{render(item,offset+i)}</div>)}
  </div>);
 }
 return <>{groups}</>;
}
