/* Optional camera input. Frames and landmarks stay in this tab and are never persisted. */
import { measurements, armDirections } from './tracking-math.js';
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
// Arms count as out of view only after this long without any, so a missed frame does not flicker the status.
const ARMS_GRACE=1000;

export function createTracker({video,onValues,onStatus,onMode,onArms=()=>{},onArmsState=()=>{},arms:armsAtStart=false}) {
  let generation=0,model=null,worker=null,workerUrl=null,workerReadyReject=null,workerTimer=null,frameTimer=null,stream=null,raf=0;
  let lastFrame=-1,lastTime=0,latest=null,baseline=null,smoothed=null,running=false,framePending=false,lastStatus='',calibratedUntil=0;
  // Arms: wanted is the person's choice; the pose model lives in the worker, or here when there is no worker.
  let wantArms=armsAtStart===true,armsModel=null,armsLoading=false,armsBroken=false,armsState='off',armsSeenAt=0,mainFiles=null;
  const notify=message=>{if(message!==lastStatus){lastStatus=message;onStatus(message);}};
  const setArmsState=next=>{if(next!==armsState){armsState=next;onArmsState(next);}};
  const resetValues=()=>{lastFrame=-1;lastTime=0;latest=null;baseline=null;smoothed=null;framePending=false;calibratedUntil=0;};
  function releaseWorker(){
    if(workerTimer)clearTimeout(workerTimer);workerTimer=null;
    if(workerReadyReject){const reject=workerReadyReject;workerReadyReject=null;reject(new Error('Worker stopped.'));}
    if(worker){worker.terminate();worker=null;}
    if(workerUrl){URL.revokeObjectURL(workerUrl);workerUrl=null;}
  }
  function release(){
    cancelAnimationFrame(raf);raf=0;running=false;
    if(frameTimer)clearTimeout(frameTimer);frameTimer=null;
    if(stream){for(const track of stream.getTracks())track.stop();stream=null;}
    video.pause();video.srcObject=null;
    if(model){model.close();model=null;}
    if(armsModel){armsModel.close();armsModel=null;}
    armsLoading=false;armsBroken=false;armsSeenAt=0;mainFiles=null;
    releaseWorker();resetValues();onArms(null);setArmsState('off');onMode(false,false);
  }
  function stop(message='Camera off. Manual controls are available.'){
    generation++;release();notify(message);
  }
  function deliverArms(arms){
    onArms(arms);
    const now=performance.now();
    if(arms&&(arms.left.upper||arms.right.upper)){armsSeenAt=now;setArmsState('seen');}
    else if(now-armsSeenAt>ARMS_GRACE)setArmsState('unseen');
  }
  function consume(raw,arms){
    if(!running)return;
    // undefined: the pose was not measured on this frame; null: it was and nobody was found.
    if(arms!==undefined&&wantArms)deliverArms(arms);
    if(!raw){latest=null;onMode(true,false);notify('No face detected. Adjust the camera or use manual controls.');return;}
    latest=raw;onMode(true,true);
    const offset=baseline||{smile:0,blink:0,turn:0,tilt:0};
    const next={smile:clamp(raw.smile-offset.smile,0,100),blink:clamp(raw.blink-offset.blink,0,100),turn:clamp(raw.turn-offset.turn,-35,35),tilt:clamp(raw.tilt-offset.tilt,-20,20)};
    if(!smoothed)smoothed=next;
    else for(const key of Object.keys(next))smoothed[key]+=(next[key]-smoothed[key])*.35;
    onValues(Object.fromEntries(Object.entries(smoothed).map(([key,value])=>[key,Math.round(value)])));
    if(performance.now()>=calibratedUntil)notify('Face detected. Movement is processed locally; no video is saved or sent.');
  }
  // The pose model reports its own progress from inside the worker.
  function onWorkerArmsState(state){
    if(state==='loading')setArmsState('loading');
    else if(state==='ready'){armsSeenAt=0;setArmsState('unseen');}
    else if(state==='off')setArmsState('off');
    else if(state==='error'){wantArms=false;armsBroken=true;onArms(null);setArmsState('error');}
  }
  function createLocalWorker(){
    return new Promise((resolve,reject)=>{
      try{
        const workerScript=new URL('./tracking-worker.js',import.meta.url).href;
        workerUrl=URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(workerScript)});`],{type:'text/javascript'}));
        const instance=new Worker(workerUrl);worker=instance;
        const fail=()=>{if(worker!==instance)return;if(workerReadyReject){const rejectReady=workerReadyReject;workerReadyReject=null;clearTimeout(workerTimer);workerTimer=null;rejectReady(new Error('Worker unavailable.'));}else stop('Tracking stopped because this browser could not process the video. Manual controls remain available.');};
        workerReadyReject=error=>{clearTimeout(workerTimer);workerTimer=null;reject(error);};
        workerTimer=setTimeout(fail,15000);
        instance.onerror=event=>{event.preventDefault();fail();};
        instance.onmessage=event=>{
          if(worker!==instance)return;
          if(event.data.type==='ready'&&workerReadyReject){clearTimeout(workerTimer);workerTimer=null;workerReadyReject=null;resolve();}
          else if(event.data.type==='result'){if(frameTimer)clearTimeout(frameTimer);frameTimer=null;framePending=false;consume(event.data.values,event.data.arms);}
          else if(event.data.type==='arms-state')onWorkerArmsState(event.data.state);
          else if(event.data.type==='error')fail();
        };
        instance.postMessage({type:'init',base:new URL('.',import.meta.url).href,arms:wantArms});
      }catch(error){reject(error);}
    });
  }
  // Without a worker the models run in this thread. Paths are resolved from this file so they follow the site's base.
  async function createMainModel(){
    const {FilesetResolver,FaceLandmarker}=await import('./assets/mediapipe/vision_bundle.mjs');
    mainFiles=await FilesetResolver.forVisionTasks(new URL('assets/mediapipe/wasm',import.meta.url).href);
    return FaceLandmarker.createFromOptions(mainFiles,{baseOptions:{modelAssetPath:new URL('assets/mediapipe/face_landmarker.task',import.meta.url).href,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
  }
  async function loadMainArms(){
    if(armsModel||armsLoading||armsBroken||!wantArms||worker||!model||!mainFiles)return;
    const attempt=generation;armsLoading=true;setArmsState('loading');
    try{
      const {PoseLandmarker}=await import('./assets/mediapipe/vision_bundle.mjs');
      const next=await PoseLandmarker.createFromOptions(mainFiles,{baseOptions:{modelAssetPath:new URL('assets/mediapipe/pose_landmarker_lite.task',import.meta.url).href,delegate:'CPU'},runningMode:'VIDEO',numPoses:1});
      if(attempt!==generation||!wantArms){next.close();if(attempt===generation)setArmsState('off');}
      else{armsModel=next;armsSeenAt=0;setArmsState('unseen');}
    }catch{if(attempt===generation){armsBroken=true;wantArms=false;onArms(null);setArmsState('error');}}
    finally{if(attempt===generation)armsLoading=false;}
    if(attempt===generation&&wantArms&&!armsModel)void loadMainArms();
  }
  function tick(time){
    if(!running)return;
    raf=requestAnimationFrame(tick);
    if(framePending||video.readyState<2||video.currentTime===lastFrame||time-lastTime<100)return;
    lastFrame=video.currentTime;lastTime=time;
    if(worker){
      framePending=true;const attempt=generation,instance=worker;
      frameTimer=setTimeout(()=>{if(running&&generation===attempt&&worker===instance)stop('Tracking stopped after a timeout. Manual controls remain available.');},8000);
      createImageBitmap(video).then(frame=>{
        if(!running||generation!==attempt||worker!==instance){frame.close();return;}
        try{instance.postMessage({type:'frame',frame,time},[frame]);}
        catch{frame.close();stop('Tracking stopped because this browser could not process the video. Manual controls remain available.');}
      }).catch(()=>{if(running&&generation===attempt)stop('Tracking stopped because this browser could not process the video. Manual controls remain available.');});
    }else{
      try{
        const values=measurements(model.detectForVideo(video,time));
        let arms;
        if(armsModel){
          try{arms=armDirections(armsModel.detectForVideo(video,time));}
          catch{armsModel.close();armsModel=null;armsBroken=true;wantArms=false;onArms(null);setArmsState('error');}
        }
        consume(values,arms);
      }catch{stop('Tracking stopped because this browser could not process the video. Manual controls remain available.');}
    }
  }
  async function start(){
    if(running)return;const attempt=++generation;onMode(false,false,true);notify('Loading the local tracking model…');let created,opened;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('camera-unavailable');
      if(typeof Worker==='function'&&typeof createImageBitmap==='function'){
        try{await createLocalWorker();}catch{if(attempt!==generation)return;releaseWorker();}
      }
      if(attempt!==generation)return;
      if(!worker){created=await createMainModel();if(attempt!==generation){created.close();return;}}
      notify('Waiting for camera permission…');
      opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
      if(attempt!==generation){opened.getTracks().forEach(track=>track.stop());if(created)created.close();return;}
      model=created||null;created=null;stream=opened;opened=null;video.srcObject=stream;await video.play();
      if(attempt!==generation)return;
      const cameraTrack=stream.getVideoTracks()[0];cameraTrack?.addEventListener('ended',()=>{if(stream?.getVideoTracks().includes(cameraTrack))stop('Camera disconnected. Manual controls remain available.');},{once:true});
      running=true;onMode(true,false);notify('Camera on. Looking for a face…');raf=requestAnimationFrame(tick);
      if(wantArms&&!worker)void loadMainArms();
    }catch(error){
      if(opened)opened.getTracks().forEach(track=>track.stop());if(created)created.close();
      if(attempt!==generation)return;
      release();notify(error?.name==='NotAllowedError'?'Camera permission was denied. Manual controls remain available.':'Camera or tracking model unavailable. Manual controls remain available.');
    }
  }
  function calibrate(){if(!latest)return false;baseline={...latest};smoothed=null;calibratedUntil=performance.now()+2000;notify('Neutral position calibrated for this session.');return true;}
  /** Switches arm tracking on or off, also while the camera is running. The pose model loads only when it is wanted. */
  function setArms(on){
    on=on===true;
    if(on===wantArms)return;
    wantArms=on;
    if(worker)worker.postMessage({type:'arms',on});
    else if(running){
      if(on)void loadMainArms();
      else if(armsModel){armsModel.close();armsModel=null;}
    }
    if(!on){onArms(null);setArmsState('off');}
  }
  return {start,stop,calibrate,setArms};
}
