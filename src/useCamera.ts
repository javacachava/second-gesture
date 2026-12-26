import {useCallback,useEffect,useRef,useState} from 'react';
import type {Tracked} from './domain';

export type CameraMode={active:boolean;detected:boolean;loading:boolean};
/** What the optional arm tracking is doing: not running, loading its model, seeing arms, or looking for them. */
export type ArmsState='off'|'loading'|'seen'|'unseen'|'error';
type Tracker={start:()=>Promise<void>;stop:(message?:string)=>void;calibrate:()=>boolean;setArms:(on:boolean)=>void};
type TrackerModule={createTracker:(options:{video:HTMLVideoElement;arms:boolean;onValues:(values:Tracked)=>void;onArms:(arms:unknown)=>void;onArmsState:(state:ArmsState)=>void;onStatus:(message:string)=>void;onMode:(active:boolean,detected:boolean,loading?:boolean)=>void})=>Tracker};

const OFF:CameraMode={active:false,detected:false,loading:false};
const IDLE='Camera off. Manual controls are available.';

/**
 * Optional face and arm tracking. Nothing runs until start() is called from a click; the tracker module,
 * its worker and the models are loaded then, and everything is released when the page is hidden,
 * left, or the camera is stopped. The generation counter makes late results from an older start harmless.
 * Arms are on by default but can be switched off at any time, which also frees their model.
 */
export function useCamera(onValues:(next:Tracked)=>void,onArms:(next:unknown)=>void){
 const [camera,setCamera]=useState<CameraMode>(OFF);
 const [status,setStatus]=useState(IDLE);
 const [preview,setPreview]=useState(false);
 const [arms,setArmsWanted]=useState(true);
 const [armsState,setArmsState]=useState<ArmsState>('off');
 const video=useRef<HTMLVideoElement>(null);
 const tracker=useRef<Tracker|null>(null);
 const generation=useRef(0);
 const alive=useRef(true);
 const mode=useRef(OFF);
 const wantArms=useRef(true);
 const sink=useRef(onValues);
 const armsSink=useRef(onArms);
 useEffect(()=>{sink.current=onValues;armsSink.current=onArms},[onValues,onArms]);

 const setMode=useCallback((active:boolean,detected:boolean,loading=false)=>{
  if(!alive.current)return;
  const next={active,detected,loading};
  mode.current=next;
  setCamera(next);
  if(!active)setPreview(false);
 },[]);

 useEffect(()=>{
  alive.current=true;
  const hidden=()=>{
   if(document.hidden&&(mode.current.active||mode.current.loading)){
    generation.current++;
    tracker.current?.stop('Camera stopped when the page was hidden.');
    setMode(false,false);
    if(alive.current)setStatus('Camera stopped when the page was hidden.');
   }
  };
  const leave=()=>{generation.current++;tracker.current?.stop();setMode(false,false)};
  document.addEventListener('visibilitychange',hidden);
  window.addEventListener('pagehide',leave);
  // The generation ref intentionally advances when cleanup cancels pending camera work.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return()=>{alive.current=false;generation.current++;tracker.current?.stop();document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',leave)};
 },[setMode]);

 const start=useCallback(async()=>{
  if(mode.current.active||mode.current.loading||!video.current)return;
  const attempt=++generation.current;
  setMode(false,false,true);
  setStatus('Loading the local tracking model…');
  try{
   if(!tracker.current){
    const trackerUrl=`${import.meta.env.BASE_URL}tracking/tracking.js`;
    const loaded=await import(/* @vite-ignore */trackerUrl) as TrackerModule;
    if(attempt!==generation.current||!video.current)return;
    tracker.current=loaded.createTracker({
     video:video.current,
     arms:wantArms.current,
     onValues:next=>{if(alive.current)sink.current(next)},
     onArms:next=>{if(alive.current)armsSink.current(next)},
     onArmsState:state=>{
      if(!alive.current)return;
      setArmsState(state);
      // A pose model that cannot load switches the option off, so the checkbox tells the truth.
      if(state==='error'){wantArms.current=false;setArmsWanted(false)}
     },
     onStatus:message=>{if(alive.current)setStatus(message)},
     onMode:setMode
    });
   }
   if(attempt===generation.current)await tracker.current.start();
  }catch{
   if(attempt===generation.current){
    setMode(false,false);
    setStatus('Camera or tracking model unavailable. Manual controls remain available.');
   }
  }
 },[setMode]);

 const stop=useCallback((message?:string)=>{
  generation.current++;
  tracker.current?.stop(message);
  setMode(false,false);
  if(!tracker.current)setStatus(message||IDLE);
 },[setMode]);

 const calibrate=useCallback(()=>tracker.current?.calibrate(),[]);
 const setArms=useCallback((on:boolean)=>{
  wantArms.current=on;
  setArmsWanted(on);
  if(!on)setArmsState('off');
  tracker.current?.setArms(on);
 },[]);
 /** True while the camera is on or starting; read from a ref so event handlers never see a stale value. */
 const busy=useCallback(()=>mode.current.active||mode.current.loading,[]);

 // The video ref travels apart from the state so reading state during render never touches a ref.
 return [{camera,status,preview,setPreview,start,stop,calibrate,busy,arms,armsState,setArms},video] as const;
}
