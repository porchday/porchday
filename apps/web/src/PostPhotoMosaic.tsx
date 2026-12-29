import React from "react";
import type {MediaPayload} from "./api";
import {usePhotoGallery} from "./PhotoGallery";
import {EncryptedPhoto} from "./Social";

/** Preview geometry only. Original media and gallery order are unchanged. */
export function PostPhotoMosaic({media}:{media:MediaPayload[]}) {
  const open=usePhotoGallery();
  const visible=media.slice(0,5),extra=media.length-visible.length;
  const first=visible[0];
  const portrait=first?.width>0&&first?.height>first.width;
  return <div className={`post-photos post-mosaic mosaic-${visible.length} mosaic-${portrait?"portrait":"landscape"}`}>
    {visible.map((photo,index)=><button
      key={photo.id}
      type="button"
      className="post-mosaic-tile"
      aria-label={`Open photo ${index+1} of ${media.length}${photo.alt?`: ${photo.alt}`:""}${index===visible.length-1&&extra?`. ${extra} more photos`:""}`}
      onClick={event=>open(photo,undefined,event.currentTarget,index===visible.length-1&&extra>0?"post":"carousel")}
    >
      <EncryptedPhoto media={photo} thumbnail/>
      {index===visible.length-1&&extra>0&&<span className="post-mosaic-overflow" aria-hidden="true">+{extra}</span>}
    </button>)}
  </div>;
}
