import React from 'react';
import type {MediaPayload} from './api';
import {MixedMediaMosaic} from './MixedMediaMosaic';
import {usePhotoGallery} from './PhotoGallery';
import {EncryptedPhoto} from './Social';
import {isVideo} from './video';

export function PostMixedMediaMosaic({media}:{media:MediaPayload[]}){
 const open=usePhotoGallery();
 return <MixedMediaMosaic media={media} render={(item,index)=>isVideo(item.mime)?<EncryptedPhoto media={item}/>:<button type="button" className="mixed-photo-open" aria-label={`Open photo ${index+1}${item.alt?`: ${item.alt}`:''}`} onClick={event=>open(item,undefined,event.currentTarget,'carousel')}><EncryptedPhoto media={item} thumbnail/></button>}/>;
}
