/* Classic worker: the MediaPipe runtime loads its local WASM through importScripts. */
let model=null,pose=null,measurements=null,armDirections=null,files=null,base='';
// Arm tracking is optional: the pose model is only fetched while the person asks for it.
let wantArms=false,poseLoading=false,poseBroken=false;
// Face and pose share one thread. When a frame takes too long, the pose is measured every second frame.
let poseEvery=1,poseTurn=0,average=0;

const tell=state=>self.postMessage({type:'arms-state',state});

async function loadPose(){
  if(pose||poseLoading||poseBroken||!wantArms||!files)return;
  poseLoading=true;tell('loading');
  try{
    const {PoseLandmarker}=await import(new URL('assets/mediapipe/vision_bundle.mjs',base));
    const next=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('assets/mediapipe/pose_landmarker_lite.task',base).href,delegate:'CPU'},runningMode:'VIDEO',numPoses:1});
    // The person may have switched arms off while the model was loading.
    if(wantArms){pose=next;tell('ready');}else{next.close();tell('off');}
  }catch{poseBroken=true;tell('error');}
  finally{poseLoading=false;}
  if(wantArms&&!pose)void loadPose();
}

function dropPose(){if(pose){pose.close();pose=null;}}

function adapt(milliseconds){
  average=average?average*.8+milliseconds*.2:milliseconds;
  if(average>120)poseEvery=2;else if(average<90)poseEvery=1;
}

self.onmessage=async event=>{
  const data=event.data;
  if(data.type==='init'){
    try{
      base=data.base;wantArms=data.arms===true;
      const [{FilesetResolver,FaceLandmarker},math]=await Promise.all([
        import(new URL('assets/mediapipe/vision_bundle.mjs',base)),import(new URL('tracking-math.js',base))
      ]);
      measurements=math.measurements;armDirections=math.armDirections;
      files=await FilesetResolver.forVisionTasks(new URL('assets/mediapipe/wasm',base).href);
      model=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('assets/mediapipe/face_landmarker.task',base).href,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
      self.postMessage({type:'ready'});
      // The camera can start while the pose model is still loading.
      void loadPose();
    }catch{self.postMessage({type:'error'});}
  }else if(data.type==='arms'){
    wantArms=data.on===true;
    if(wantArms)void loadPose();
    else{dropPose();tell('off');}
  }else if(data.type==='frame'){
    try{
      const started=performance.now();
      const values=measurements(model.detectForVideo(data.frame,data.time));
      // undefined: not measured this time. null: measured and nobody found. An object: the arm directions.
      let arms;
      if(pose){
        poseTurn=(poseTurn+1)%poseEvery;
        if(poseTurn===0){
          try{arms=armDirections(pose.detectForVideo(data.frame,data.time));}
          catch{dropPose();poseBroken=true;tell('error');}
        }
      }
      adapt(performance.now()-started);
      self.postMessage({type:'result',values,arms});
    }catch{self.postMessage({type:'error'});}
    finally{data.frame.close();}
  }
};
