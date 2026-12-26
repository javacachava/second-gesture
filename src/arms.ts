import type {VRM,VRMHumanBoneName} from '@pixiv/three-vrm';
import * as THREE from 'three';
import type {Arms} from './domain';

/**
 * Arm rig. Each arm is two aimed segments: the upper arm points where the shoulder-to-elbow direction says,
 * the forearm where the elbow-to-wrist direction says. A direction is turned into the bone's own rotation
 * from where the model's rest pose points, so it works for any rig and any arm length.
 */
type Side='left'|'right';
type Part='upper'|'lower';
const SIDES:readonly Side[]=['left','right'];
const PARTS:readonly Part[]=['upper','lower'];

export type ArmBones={upper:THREE.Object3D;lower:THREE.Object3D;upperRest:THREE.Vector3;lowerRest:THREE.Vector3};
export type ArmRig=Record<Side,ArmBones|null>;
type Segment={dir:THREE.Vector3;weight:number};
export type ArmState=Record<Side,Record<Part,Segment>>&{reach:number};

const AXIS_Z=new THREE.Vector3(0,0,1);
// How quickly a direction follows its target, and how quickly an arm joins or leaves the tracked pose (per second).
const FOLLOW=16,JOIN=9,LEAVE=3.5;

const segment=():Segment=>({dir:new THREE.Vector3(0,-1,0),weight:0});
export const createArmState=():ArmState=>({left:{upper:segment(),lower:segment()},right:{upper:segment(),lower:segment()},reach:0});

/**
 * Finds the arm bones and the direction each segment points in the rest pose. In the normalized rig every
 * bone starts with no rotation, so the offset of a child inside its parent is the direction of that segment.
 */
export function armRigOf(vrm:VRM):ArmRig{
 const node=(name:VRMHumanBoneName)=>vrm.humanoid?.getNormalizedBoneNode(name)??null;
 const side=(which:Side):ArmBones|null=>{
  const upper=node(`${which}UpperArm`),lower=node(`${which}LowerArm`),hand=node(`${which}Hand`);
  if(!upper||!lower||!hand||!upper.parent)return null;
  const upperRest=lower.position.clone().normalize(),lowerRest=hand.position.clone().normalize();
  const finite=[...upperRest.toArray(),...lowerRest.toArray()].every(Number.isFinite);
  return finite&&upperRest.lengthSq()>.5&&lowerRest.lengthSq()>.5?{upper,lower,upperRest,lowerRest}:null;
 };
 return {left:side('left'),right:side('right')};
}

const goal=new THREE.Vector3();
/**
 * Moves the smoothed directions toward the target. `snap` jumps straight there (reduced motion, hidden page).
 * Returns true once nothing is still moving.
 */
export function stepArms(state:ArmState,target:Arms,delta:number,snap:boolean):boolean{
 let settled=true,reach=0;
 for(const side of SIDES){
  for(const part of PARTS){
   const current=state[side][part],wanted=target[side][part];
   if(wanted){
    goal.set(wanted[0],wanted[1],wanted[2]);
    // A part that is not engaged starts from its target instead of sweeping in from a stale direction.
    if(snap||current.weight<.02||current.dir.lengthSq()<1e-6)current.dir.copy(goal);
    else{current.dir.lerp(goal,1-Math.exp(-delta*FOLLOW));if(current.dir.lengthSq()<1e-6)current.dir.copy(goal);current.dir.normalize();settled=false}
   }
   const to=wanted?1:0;
   if(snap)current.weight=to;
   else{
    current.weight+=(to-current.weight)*(1-Math.exp(-delta*(to>current.weight?JOIN:LEAVE)));
    if(Math.abs(to-current.weight)<.004)current.weight=to;else settled=false;
   }
  }
  reach=Math.max(reach,extent(state[side]));
 }
 state.reach=reach;
 return settled;
}

/**
 * How far an arm goes beyond a relaxed one, from 0 to 1: the camera backs away only when a hand is raised above
 * the shoulder or the arm is held out wide, never merely because tracking is on. Both segments count the same,
 * which is close enough to frame a hand without knowing the model's arm lengths.
 */
const RAISED_FROM=.05,RAISED_FULL=.55,WIDE_ALLOWANCE=.35;
function extent(arm:Record<Part,Segment>):number{
 const {upper,lower}=arm;
 const height=(upper.dir.y*upper.weight+lower.dir.y*lower.weight)/2;
 const width=(Math.abs(upper.dir.x)*upper.weight+Math.abs(lower.dir.x)*lower.weight)/2;
 const beyond=Math.max(height,width-WIDE_ALLOWANCE);
 return Math.min(1,Math.max(0,(beyond-RAISED_FROM)/(RAISED_FULL-RAISED_FROM)));
}

const parentTurn=new THREE.Quaternion(),local=new THREE.Vector3(),turn=new THREE.Quaternion();
/** Turns `bone` so that its rest direction points along `world`, blended in by `weight`. */
function aim(bone:THREE.Object3D,rest:THREE.Vector3,world:THREE.Vector3,weight:number){
 if(!bone.parent)return;
 bone.parent.getWorldQuaternion(parentTurn).invert();
 local.copy(world).applyQuaternion(parentTurn);
 turn.setFromUnitVectors(rest,local);
 bone.quaternion.slerp(turn,weight);
}

/** Poses both arms for one frame. `relaxed` is the roll that lets each upper arm hang, measured per model. */
export function applyArms(rig:ArmRig,state:ArmState,relaxed:Record<Side,number>){
 for(const side of SIDES){
  const bones=rig[side];
  if(!bones)continue;
  // Start from the relaxed pose; whatever is engaged is blended away from it.
  bones.upper.quaternion.setFromAxisAngle(AXIS_Z,relaxed[side]);
  bones.lower.quaternion.identity();
  const {upper,lower}=state[side];
  if(upper.weight>.001)aim(bones.upper,bones.upperRest,upper.dir,upper.weight);
  // The forearm is aimed after the upper arm moved, because its parent is the upper arm.
  if(lower.weight>.001)aim(bones.lower,bones.lowerRest,lower.dir,lower.weight);
 }
}
