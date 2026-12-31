import React,{useEffect,useState} from 'react';
/** Keep playback controls in screen space when the video pixels are zoomed. */
export function ZoomedVideoControls({stage}:{stage:React.RefObject<HTMLDivElement|null>}){
 const [video,setVideo]=useState<HTMLVideoElement|null>(null),[state,setState]=useState({paused:true,muted:false,time:0,duration:0}),[error,setError]=useState('');
 useEffect(()=>{
  const root=stage.current;if(!root)return;
  let current:HTMLVideoElement|null=null,restore=()=>{};
  const attach=()=>{const next=root.querySelector('video');if(next===current)return;restore();current=next;setVideo(next);if(!next)return;
   const controls=next.controls;next.controls=false;
   const update=()=>setState({paused:next.paused,muted:next.muted,time:next.currentTime,duration:Number.isFinite(next.duration)?next.duration:0});
   const events=['play','pause','ended','timeupdate','durationchange','loadedmetadata','volumechange'];events.forEach(name=>next.addEventListener(name,update));update();
   restore=()=>{events.forEach(name=>next.removeEventListener(name,update));next.controls=controls;};
  };
  const observer=new MutationObserver(attach);observer.observe(root,{childList:true,subtree:true});attach();return()=>{observer.disconnect();restore();};
 },[stage]);
 if(!video)return null;
 return <div className="viewer-video-controls" aria-label="Video playback controls">
  <button type="button" onClick={()=>{setError('');if(video.paused)void video.play().catch(()=>setError('Could not play video. Try again.'));else video.pause();}}>{state.paused?'Play':'Pause'}</button>
  <input type="range" aria-label="Video position" min={0} max={state.duration||1} step={.1} value={Math.min(state.time,state.duration||1)} disabled={!state.duration} onChange={e=>{video.currentTime=Number(e.target.value);}}/>
  <button type="button" onClick={()=>{video.muted=!video.muted;}}>{state.muted?'Unmute':'Mute'}</button>
  {error&&<span role="status">{error}</span>}
 </div>;
}
