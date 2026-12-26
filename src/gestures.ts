import type {Arms,ArmParts,Vec3} from './domain';

export type GestureId='rest'|'wave'|'cheer';
export const gestureOrder:readonly GestureId[]=['rest','wave','cheer'];

const aim=(x:number,y:number,z:number):Vec3=>{
 const length=Math.hypot(x,y,z);
 return [x/length,y/length,z/length];
};
const relaxed:ArmParts={upper:null,lower:null};
const flip=(direction:Vec3|null):Vec3|null=>direction?[-direction[0],direction[1],direction[2]]:null;
const mirror=(side:ArmParts):ArmParts=>({upper:flip(side.upper),lower:flip(side.lower)});

// Stage space, as the camera sees it: +x is the character's left, so its right arm is the one at -x.
// Cheer is a wide V: elbows out above the shoulders so the hands clear big heads and hair.
const CHEER:ArmParts={upper:aim(.8,.6,.05),lower:aim(.42,.9,.05)};
// Wave keeps the elbow out at about shoulder height and raises the forearm beside the head.
const WAVE_UPPER:Vec3=aim(-.86,-.1,.12);
const WAVE_HZ=1.7;

/**
 * Arm directions for a manual gesture. `time` (seconds) animates the wave; null holds it still for people
 * who prefer reduced motion. Rest sends nothing: the arms hang relaxed on their own.
 */
export function gestureArms(id:GestureId,time:number|null):Arms{
 if(id==='cheer')return {left:CHEER,right:mirror(CHEER)};
 if(id==='wave'){
  // The forearm stands up and sweeps from side to side; the upper arm keeps still.
  const sweep=time===null?0:Math.sin(time*Math.PI*2*WAVE_HZ);
  return {left:relaxed,right:{upper:WAVE_UPPER,lower:aim(-.14+sweep*.42,.97,.08)}};
 }
 return {left:relaxed,right:relaxed};
}

/** Per part, what the camera sees wins over the manual gesture. */
export function overlay(tracked:Arms|null,base:Arms):Arms{
 if(!tracked)return base;
 return {
  left:{upper:tracked.left.upper??base.left.upper,lower:tracked.left.lower??base.left.lower},
  right:{upper:tracked.right.upper??base.right.upper,lower:tracked.right.lower??base.right.lower}
 };
}
