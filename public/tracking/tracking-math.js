const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const average = (a, b) => (a + b) / 2;

export function measurements(result) {
  const points=result.faceLandmarks?.[0],categories=result.faceBlendshapes?.[0]?.categories;
  if (!points || !categories || ![1,33,234,263,454].every(i=>points[i])) return null;
  const scores=Object.fromEntries(categories.map(item=>[item.categoryName,item.score]));
  if (![scores.jawOpen,scores.eyeBlinkLeft,scores.eyeBlinkRight].every(Number.isFinite)) return null;
  const nose=points[1],left=points[234],right=points[454],eyeLeft=points[33],eyeRight=points[263];
  if (![nose.x,left.x,right.x,eyeLeft.x,eyeRight.x,eyeLeft.y,eyeRight.y].every(Number.isFinite)) return null;
  const sideDistance=Math.abs(right.x-left.x);
  if(sideDistance<0.01)return null;
  const turn=clamp((nose.x-average(left.x,right.x))/sideDistance*120,-35,35);
  let angle=Math.atan2(eyeRight.y-eyeLeft.y,eyeRight.x-eyeLeft.x)*180/Math.PI;
  if(angle>90)angle-=180;else if(angle< -90)angle+=180;
  return {smile:clamp(scores.jawOpen*100,0,100),blink:clamp(average(scores.eyeBlinkLeft,scores.eyeBlinkRight)*100,0,100),turn,tilt:clamp(angle,-20,20)};
}

// Pose Landmarker ids: shoulder, elbow and wrist of each side. "left" is the person's own left,
// which is the avatar's own left too: the avatar copies the camera picture as a puppet would.
const ARM_POINTS={left:[11,13,15],right:[12,14,16]};
// A joint counts as seen from this visibility on; the model reports a guess for joints outside the picture.
const SEEN=.5;
// Shorter segments than this (in metres) carry no usable direction.
const MIN_SEGMENT=.02;

const seen=point=>Boolean(point)&&[point.x,point.y,point.z].every(Number.isFinite)&&(point.visibility??1)>=SEEN;

/**
 * Unit vector from joint a to joint b in stage space: x to the right of the picture, y up, z toward the
 * viewer. World landmarks are metres with y growing downward and z growing away from the camera, so y and z
 * are flipped. Only the direction travels: every avatar keeps its own arm lengths.
 */
function between(a,b){
  const x=b.x-a.x,y=a.y-b.y,z=a.z-b.z;
  const length=Math.hypot(x,y,z);
  return length<MIN_SEGMENT?null:[x/length,y/length,z/length];
}

/**
 * Direction of each upper arm (shoulder to elbow) and forearm (elbow to wrist), or null for what is not in
 * view. A forearm needs its upper arm: without it the elbow is unknown. Returns null when nobody is detected.
 */
export function armDirections(result) {
  const points=result.worldLandmarks?.[0];
  if (!points) return null;
  const arms={};
  for (const [side,[shoulder,elbow,wrist]] of Object.entries(ARM_POINTS)) {
    const upperSeen=seen(points[shoulder])&&seen(points[elbow]);
    const lowerSeen=upperSeen&&seen(points[wrist]);
    arms[side]={upper:upperSeen?between(points[shoulder],points[elbow]):null,lower:lowerSeen?between(points[elbow],points[wrist]):null};
  }
  return arms;
}
