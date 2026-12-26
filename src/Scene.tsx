import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {VRMLoaderPlugin,VRMUtils,type VRM,type VRMHumanBoneName} from '@pixiv/three-vrm';
import {useEffect,useMemo,useRef,useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {applyArms,armRigOf,createArmState,stepArms} from './arms';
import type {Character} from './characters';
import {mix} from './color';
import {effective,type Arms,type Values} from './domain';
import {Fallback} from './Fallback';
import {gestureArms,overlay,type GestureId} from './gestures';
import {loadModel} from './models';

export type RenderStatus='loading'|'model'|'fallback3d'|'fallback2d';
type Props={values:Values;label:string;character:Character;live:boolean;arms:Arms|null;gesture:GestureId;onStatus:(status:RenderStatus,expressions?:string[])=>void};

const DEG=Math.PI/180;
// Every model is scaled so the distance from its head bone to the top of its head is CROWN units and
// the head bone sits at HEAD_Y. All characters therefore get the same head size and place on the stage.
const CROWN=1.5,HEAD_Y=-.12;
// The camera backs away this far while the arms are raised, so the whole gesture stays in the picture.
const CAMERA_Z=7,PULL_BACK=2.6;

type Caps={mouth:string|null;blink:string[];joy:string|null;sorrow:string|null;angry:string|null;fun:string|null;names:string[]};
type Rig={head:THREE.Object3D|null;neck:THREE.Object3D|null;chest:THREE.Object3D|null;leftRoll:number;rightRoll:number};

const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));
// Turn each upper arm needs to hang down, measured once on the freshly framed model (see hang()).
const rolls=new WeakMap<VRM,{left:number;right:number}>();

/** VRM 0.x names (a, joy, sorrow, fun) arrive from three-vrm already mapped to the 1.0 names; both are accepted. */
function detect(vrm:VRM):Caps{
 const manager=vrm.expressionManager;
 const has=(name:string)=>Boolean(manager?.getExpression(name));
 const first=(names:string[])=>names.find(has)??null;
 return {
  mouth:first(['aa','a']),
  blink:has('blink')?['blink']:['blinkLeft','blinkRight'].filter(has),
  joy:first(['happy','joy']),
  sorrow:first(['sad','sorrow']),
  angry:first(['angry']),
  fun:first(['relaxed','fun']),
  names:manager?manager.expressions.map(expression=>expression.expressionName):[]
 };
}

function rigOf(vrm:VRM):Rig{
 const node=(name:VRMHumanBoneName)=>vrm.humanoid?.getNormalizedBoneNode(name)??null;
 const roll=rolls.get(vrm);
 return {head:node('head'),neck:node('neck'),chest:node('upperChest')??node('chest')??node('spine'),leftRoll:roll?.left??0,rightRoll:roll?.right??0};
}

/**
 * Turn that makes one upper arm hang down, `spread` radians away from the vertical on its own side.
 * The models are authored in a T pose and their rigs do not agree on the sign of a roll, so the turn is
 * measured on the loaded model (direction of the arm on screen, before and after a small test turn).
 */
function hang(vrm:VRM,side:'left'|'right',spread:number):number{
 const bone=(name:VRMHumanBoneName)=>vrm.humanoid?.getNormalizedBoneNode(name)??null;
 const upper=bone(side==='left'?'leftUpperArm':'rightUpperArm');
 const lower=bone(side==='left'?'leftLowerArm':'rightLowerArm')??bone(side==='left'?'leftHand':'rightHand');
 if(!upper||!lower)return 0;
 const from=new THREE.Vector3(),to=new THREE.Vector3();
 // Angle of the arm measured from straight down, growing counter-clockwise as the camera sees it.
 const angle=()=>{vrm.scene.updateMatrixWorld(true);upper.getWorldPosition(from);lower.getWorldPosition(to);to.sub(from);return Math.atan2(to.x,-to.y)};
 const rest=angle();
 upper.rotation.z=.1;
 const gain=Math.sign(wrap(angle()-rest))||1;
 upper.rotation.z=0;
 vrm.scene.updateMatrixWorld(true);
 return wrap((Math.sin(rest)>=0?1:-1)*spread-rest)*gain;
}

/** Scales and places a freshly loaded model on the shared head size and position. */
function frame(vrm:VRM,character:Character){
 vrm.scene.updateMatrixWorld(true);
 const origin=new THREE.Vector3();
 (vrm.humanoid?.getNormalizedBoneNode('head')??vrm.scene).getWorldPosition(origin);
 const reach=new THREE.Box3().setFromObject(vrm.scene).max.y-origin.y;
 if(!Number.isFinite(reach)||reach<.01)throw new Error('Invalid avatar bounds');
 const scale=CROWN*character.zoom/reach;
 vrm.scene.scale.setScalar(scale);
 vrm.scene.position.set(-origin.x*scale,HEAD_Y+character.lift-origin.y*scale,-origin.z*scale);
 // Skinned meshes are culled by their rest-pose box; the relaxed arms leave it, so culling stays off.
 vrm.scene.traverse(object=>{object.frustumCulled=false});
 vrm.scene.updateMatrixWorld(true);
 rolls.set(vrm,{left:hang(vrm,'left',character.arm),right:hang(vrm,'right',character.arm)});
}

/** Drives bones and expressions for one frame. time is null when the person prefers reduced motion. */
function applyPose(vrm:VRM,rig:Rig,caps:Caps,v:Values,character:Character,time:number|null){
 const turn=v.turn*DEG,tilt=-v.tilt*DEG,share=rig.neck?.6:1;
 if(rig.neck){rig.neck.rotation.y=turn*(1-share);rig.neck.rotation.z=tilt*(1-share)}
 if(rig.head){
  rig.head.rotation.y=turn*share+(time===null?0:Math.sin(time*.55)*.012);
  rig.head.rotation.z=tilt*share;
  rig.head.rotation.x=time===null?0:Math.sin(time*.8+1)*.016;
 }
 if(rig.chest)rig.chest.rotation.x=time===null?0:Math.sin(time*1.6)*.012;
 // The arms are posed afterwards by applyArms(): relaxed unless a gesture or the camera moves them.
 const manager=vrm.expressionManager;
 if(manager){
  const put=(name:string|null,percent:number)=>{if(name)manager.setValue(name,percent/100)};
  put(caps.mouth,v.smile);
  for(const name of caps.blink)put(name,v.blink);
  put(caps.joy,v.joy);put(caps.sorrow,v.sorrow);put(caps.angry,v.angry);put(caps.fun,v.fun);
 }
}

function ContextGuard({onStatus}:{onStatus:Props['onStatus']}){
 const {gl}=useThree();
 useEffect(()=>{
  const lost=(event:Event)=>{event.preventDefault();onStatus('fallback2d')};
  gl.domElement.addEventListener('webglcontextlost',lost);
  return()=>gl.domElement.removeEventListener('webglcontextlost',lost);
 },[gl,onStatus]);
 return null;
}

function Character({values,character,live,arms,gesture,onStatus}:Pick<Props,'values'|'character'|'live'|'arms'|'gesture'|'onStatus'>){
 const [model,setModel]=useState<VRM|null>(null);
 const [failed,setFailed]=useState(false);
 const {invalidate}=useThree();
 const rig=useMemo(()=>model?rigOf(model):null,[model]);
 const caps=useMemo(()=>model?detect(model):null,[model]);
 const armRig=useMemo(()=>model?armRigOf(model):null,[model]);
 // The smoothed arms outlive a model, so a gesture carries on when another character is picked.
 const armState=useRef(createArmState());
 // The newest arms and gesture, read on every frame without rebuilding the frame callback.
 const wanted=useRef({arms,gesture});
 useEffect(()=>{wanted.current={arms,gesture}},[arms,gesture]);

 // Load on mount and whenever another character is picked. The previous model stays on screen until the new one is ready.
 useEffect(()=>{
  let cancelled=false;
  onStatus('loading');
  const loader=new GLTFLoader();
  loader.register(parser=>new VRMLoaderPlugin(parser));
  loadModel(character.file)
   .then(bytes=>loader.parseAsync(bytes,`${import.meta.env.BASE_URL}assets/models/`))
   .then(gltf=>{
    const vrm=gltf.userData.vrm as VRM|undefined;
    if(!vrm?.scene)throw new Error('Invalid avatar');
    if(cancelled){VRMUtils.deepDispose(vrm.scene);return}
    try{VRMUtils.rotateVRM0(vrm);frame(vrm,character)}catch(error){VRMUtils.deepDispose(vrm.scene);throw error}
    setFailed(false);setModel(vrm);
    onStatus('model',detect(vrm).names);
    invalidate();
   })
   .catch(()=>{if(!cancelled){setModel(null);setFailed(true);onStatus('fallback3d');invalidate()}});
  return()=>{cancelled=true};
 },[character,invalidate,onStatus]);

 // A replaced or removed model gives its GPU memory back once the next one is on screen.
 useEffect(()=>()=>{if(model)VRMUtils.deepDispose(model.scene)},[model]);

 useFrame((state,delta)=>{
  if(!model||!rig||!caps)return;
  const time=live?state.clock.elapsedTime:null;
  // A gesture sets the arms; whatever the camera sees of them takes over, part by part.
  stepArms(armState.current,overlay(wanted.current.arms,gestureArms(wanted.current.gesture,time)),live?Math.min(delta,.1):0,!live);
  applyPose(model,rig,caps,effective(values),character,time);
  if(armRig)applyArms(armRig,armState.current,{left:rig.leftRoll,right:rig.rightRoll});
  // The camera backs away as the arms rise (smoothstep of how far they are engaged).
  const reach=armState.current.reach;
  state.camera.position.z=CAMERA_Z+PULL_BACK*reach*reach*(3-2*reach);
  model.update(live?Math.min(delta,.05):0);
 });
 // The scene renders on demand: every change that affects the picture asks for a frame.
 useEffect(()=>{invalidate()},[model,values,character,live,arms,gesture,invalidate]);
 // While idle motion is allowed, keep a gentle 30 frames per second so breathing and hair can move.
 useEffect(()=>{
  if(!live)return;
  const timer=setInterval(invalidate,33);
  return()=>clearInterval(timer);
 },[live,invalidate]);

 if(model)return <primitive object={model.scene} dispose={null}/>;
 return failed?<Procedural values={values} tint={character.tint}/>:null;
}

/** Abstract 3D stand-in, shown only if a model file cannot be loaded. */
function Procedural({values,tint}:{values:Values;tint:string}){
 const v=effective(values),eyes=Math.max(.06,1-v.blink/100),dark=mix(tint,'#0d0f11',.82),mid=mix(tint,'#0d0f11',.6);
 return <group rotation={[0,v.turn*DEG,-v.tilt*DEG]}>
  <mesh position={[0,-1.65,-.12]} scale={[1.03,.67,.52]}><sphereGeometry args={[1,40,28]}/><meshStandardMaterial color={dark} roughness={.42}/></mesh>
  <mesh position={[0,-.92,-.06]} scale={[.27,.35,.27]}><sphereGeometry args={[1,32,24]}/><meshStandardMaterial color={mix(tint,'#0d0f11',.2)} roughness={.4}/></mesh>
  <mesh position={[0,.2,-.14]} scale={[1.02,1.16,.61]}><sphereGeometry args={[1,48,32]}/><meshStandardMaterial color={mid} roughness={.53}/></mesh>
  <mesh position={[0,.16,.12]} scale={[.88,1.02,.62]}><sphereGeometry args={[1,48,32]}/><meshStandardMaterial color={tint} roughness={.47}/></mesh>
  {[-.3,.3].map(x=><mesh key={x} position={[x,.27,.71]} scale={[.058,.1*eyes,.03]}><sphereGeometry args={[1,24,16]}/><meshStandardMaterial color="#14181b"/></mesh>)}
  <mesh position={[0,-.02,.765]} scale={[.041,.053,.03]}><sphereGeometry args={[1,24,16]}/><meshStandardMaterial color={mix(tint,'#0d0f11',.3)}/></mesh>
  <mesh position={[0,-.34,.71]} scale={[.22,Math.max(.018,v.smile*.0014),.028]}><sphereGeometry args={[1,24,16]}/><meshStandardMaterial color="#14181b"/></mesh>
 </group>;
}

export function AvatarScene({values,label,character,live,arms,gesture,onStatus}:Props){
 return <Canvas frameloop="demand" dpr={[1,1.5]} camera={{fov:30,position:[0,0,CAMERA_Z]}} gl={{alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'}} fallback={<Fallback values={values} label={label} tint={character.tint}/>}>
  <ambientLight intensity={.6}/>
  <hemisphereLight args={[0xf2f6ff,0x20242a,1.5]}/>
  <directionalLight position={[-3.5,4.5,6]} intensity={2.2}/>
  <directionalLight position={[5,1.5,-3]} color={character.tint} intensity={2.6}/>
  <directionalLight position={[3.5,-1,5]} color="#dbe8ff" intensity={.8}/>
  <ContextGuard onStatus={onStatus}/>
  <Character values={values} character={character} live={live} arms={arms} gesture={gesture} onStatus={onStatus}/>
 </Canvas>;
}
