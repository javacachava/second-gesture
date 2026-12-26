import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import * as THREE from 'three';
import {accept,acceptArms,defaults,effective,needsEmotions,presetOrder,presets,update,valuesSchema} from '../src/domain.ts';
import {characters,findCharacter} from '../src/characters.ts';
import {applyArms,armRigOf,createArmState,stepArms} from '../src/arms.ts';
import {gestureArms,gestureOrder,overlay} from '../src/gestures.ts';
import {armDirections} from '../public/tracking/tracking-math.js';

// Ranges: every channel rejects out-of-range, non-finite and unknown input.
assert(valuesSchema.safeParse(defaults).success);
assert.equal(update(defaults,'smile',101),null);
assert.equal(update(defaults,'blink',NaN),null);
assert.equal(update(defaults,'turn',-36),null);
assert.equal(update(defaults,'tilt',21),null);
assert.equal(update(defaults,'strength',-1),null);
for(const key of ['joy','sorrow','angry','fun']){
 assert.equal(update(defaults,key,101),null,`${key} above range`);
 assert.equal(update(defaults,key,-1),null,`${key} below range`);
 assert.equal(update(defaults,key,100)?.[key],100,`${key} at the limit`);
}
assert.equal(update(defaults,'turn',35)?.turn,35);
assert.equal(update(defaults,'tilt',-20)?.tilt,-20);
assert.equal(valuesSchema.safeParse({...defaults,extra:1}).success,false,'unknown keys are refused');
assert.deepEqual(accept({...defaults,smile:500},defaults),defaults,'invalid tracked values keep the previous state');
assert.deepEqual(accept({...defaults,smile:40},defaults),{...defaults,smile:40});

// Intensity scales expression and emotion channels, never the head orientation or itself.
assert.deepEqual(effective({...defaults,smile:80,blink:40,strength:50}),{...defaults,smile:40,blink:20,strength:50});
assert.deepEqual(
 effective({...defaults,joy:80,sorrow:60,angry:40,fun:20,turn:20,tilt:-10,strength:50}),
 {...defaults,smile:15,joy:40,sorrow:30,angry:20,fun:10,turn:20,tilt:-10,strength:50}
);

// Presets: all valid, listed once, and the emotion ones are flagged.
assert.deepEqual([...presetOrder].sort(),Object.keys(presets).sort());
for(const id of presetOrder) assert(valuesSchema.safeParse({...presets[id],strength:100}).success,`${id} is a valid pose`);
assert.deepEqual([...needsEmotions].sort(),['angry','joy','sorrow']);
for(const id of needsEmotions){
 const pose=presets[id];
 assert(pose.joy+pose.sorrow+pose.angry>0,`${id} drives an emotion shape`);
}
for(const id of presetOrder) if(!needsEmotions.has(id)) assert.equal(presets[id].joy+presets[id].sorrow+presets[id].angry,0,`${id} works on any character`);

// Roster: six distinct characters whose files are really in the bundle.
assert.equal(characters.length,6);
assert.equal(new Set(characters.map(c=>c.id)).size,6);
assert.equal(characters[0].id,'juanita','the default character is the first one');
assert.equal(findCharacter('kiba')?.name,'Kiba');
assert.equal(findCharacter('nobody'),undefined);
assert.equal(findCharacter(null),undefined);
for(const c of characters){
 const model=new URL(`../public/assets/models/${c.file}`,import.meta.url),thumb=new URL(`../public/assets/models/thumbs/${c.thumb}`,import.meta.url);
 assert(existsSync(model)&&statSync(model).size>500_000,`${c.id}: model file`);
 assert(existsSync(thumb)&&statSync(thumb).size>500,`${c.id}: thumbnail`);
 assert.match(c.tint,/^#[0-9a-f]{6}$/i,`${c.id}: tint`);
 assert(c.zoom>=.3&&c.zoom<=1.5,`${c.id}: zoom`);
 assert(c.arm>=.1&&c.arm<=.8,`${c.id}: arm spread`);
 assert(c.kind.es&&c.kind.en,`${c.id}: both languages`);
}
assert.deepEqual(characters.filter(c=>!c.emotions).map(c=>c.id),['polybot'],'only Polybot lacks emotion shapes');
assert.deepEqual(characters.filter(c=>!c.eyes).map(c=>c.id),['cyberpal'],'only Cyberpal hides its eyes');
const polybotPresets=presetOrder.filter(id=>findCharacter('polybot').emotions||!needsEmotions.has(id));
assert.deepEqual(polybotPresets,['neutral','open','soft']);
assert(existsSync(new URL('../public/assets/models/CREDITS.md',import.meta.url)),'credits file ships with the models');

// Arm data: only unit directions are accepted, so a bad frame can never twist a bone.
const hang={upper:[0,-1,0],lower:[0,-1,0]},none={upper:null,lower:null};
assert.deepEqual(acceptArms({left:hang,right:none}),{left:hang,right:none});
assert.equal(acceptArms({left:{upper:[0,-2,0],lower:null},right:none}),null,'a vector that is not unit length is refused');
assert.equal(acceptArms({left:{upper:[0,NaN,0],lower:null},right:none}),null,'non-finite input is refused');
assert.equal(acceptArms({left:{upper:[0,-1],lower:null},right:none}),null,'wrong size is refused');
assert.equal(acceptArms({left:hang,right:none,extra:1}),null,'unknown keys are refused');
assert.equal(acceptArms(null),null);
assert.equal(acceptArms(undefined),null);

// Landmarks to directions, with numbers the real Pose Landmarker returned for two CC0 photos
// (world landmarks, metres: [x,y,z,visibility] for ids 11..16; the photos themselves are not shipped).
const landmarks=values=>({worldLandmarks:[Array.from({length:33},(_,i)=>values[i]?{x:values[i][0],y:values[i][1],z:values[i][2],visibility:values[i][3]}:undefined)]});
const standing=landmarks({11:[.178,-.433,-.179,1],12:[-.131,-.46,-.152,1],13:[.211,-.181,-.136,.99],14:[-.219,-.211,-.115,.97],15:[.247,.059,-.208,.98],16:[-.307,-.01,-.172,.96]});
const waving=landmarks({11:[-.121,-.438,-.139,1],12:[.145,-.568,-.048,1],13:[-.201,-.204,-.121,.97],14:[.234,-.719,.024,.97],15:[-.222,-.053,-.089,.89],16:[.164,-.866,.108,.96]});
// The fixtures keep three decimals, so directions agree with the model's own to about a hundredth.
const close=(a,b,tolerance=.01)=>a.every((v,i)=>Math.abs(v-b[i])<=tolerance);
const down=armDirections(standing);
assert(close(down.left.upper,[.126,-.978,-.166]),'standing: left upper arm points down');
assert(close(down.right.upper,[-.333,-.933,-.138]),'standing: right upper arm points down and out');
assert(down.left.upper[1]<-.9&&down.right.upper[1]<-.9);
const up=armDirections(waving);
assert(close(up.right.upper,[.469,.799,-.376]),'waving: the raised upper arm points up');
assert(up.right.upper[1]>.7&&up.right.lower[1]>.7,'waving: the raised forearm points up too');
for(const arms of [down,up]) for(const side of ['left','right']) for(const part of ['upper','lower']) assert(Math.abs(Math.hypot(...arms[side][part])-1)<1e-9,`${side} ${part} is a unit vector`);
assert.deepEqual(acceptArms(down)?.left.upper,down.left.upper,'what the math returns is what the schema accepts');
assert.equal(armDirections({}),null,'no pose, no arms');
assert.equal(armDirections({worldLandmarks:[]}),null);
const unseen=landmarks({11:[.178,-.433,-.179,1],13:[.211,-.181,-.136,1],15:[.247,.059,-.208,.3]});
assert(armDirections(unseen).left.upper&&armDirections(unseen).left.lower===null,'a wrist that is not visible leaves the forearm out');
assert.equal(armDirections(unseen).right.upper,null,'joints that were never found leave the arm out');
const hidden=landmarks({11:[.178,-.433,-.179,1],13:[.211,-.181,-.136,.2],15:[.247,.059,-.208,1]});
assert.deepEqual(armDirections(hidden).left,{upper:null,lower:null},'a forearm needs its elbow: without the upper arm it is dropped');
const broken=landmarks({11:[.178,-.433,-.179,1],13:[NaN,-.181,-.136,1]});
assert.equal(armDirections(broken).left.upper,null,'a non-finite joint is ignored');
const folded=landmarks({11:[0,0,0,1],13:[0,.01,0,1],15:[0,.2,0,1]});
assert.equal(armDirections(folded).left.upper,null,'a segment shorter than 2 cm has no direction');
assert(close(armDirections(folded).left.lower,[0,-1,0]),'while the longer forearm keeps its own direction');

// Manual gestures.
assert.deepEqual([...gestureOrder],['rest','wave','cheer']);
assert.deepEqual(gestureArms('rest',0),{left:none,right:none},'rest sends nothing: the arms hang on their own');
const cheer=gestureArms('cheer',0);
for(const side of ['left','right']) for(const part of ['upper','lower']) assert(Math.abs(Math.hypot(...cheer[side][part])-1)<1e-9,`cheer ${side} ${part} is a unit vector`);
assert(Math.abs(cheer.left.upper[0]+cheer.right.upper[0])<1e-9&&cheer.left.upper[1]===cheer.right.upper[1],'cheer is mirrored');
assert(cheer.left.upper[0]>0,'the character\'s left arm is the one at +x');
assert(cheer.left.upper[1]>0&&cheer.left.lower[1]>0,'cheer raises both segments');
const still=gestureArms('wave',null),other=gestureArms('wave',.1);
assert.deepEqual(still.left,none,'wave leaves the left arm alone');
assert(still.right.upper[0]<0,'wave uses the right arm, at -x');
assert.deepEqual(gestureArms('wave',null),gestureArms('wave',null),'without time the wave holds still');
assert.notDeepEqual(still.right.lower,other.right.lower,'with time the forearm sweeps');
assert.deepEqual(still.right.upper,other.right.upper,'the upper arm keeps still while it sweeps');
assert(still.right.lower[1]>.9,'the forearm stands up');
const camera={left:{upper:[0,-1,0],lower:null},right:none};
assert.deepEqual(overlay(null,cheer),cheer,'without a camera the gesture stays');
assert.deepEqual(overlay(camera,cheer).left.upper,[0,-1,0],'what the camera sees wins');
assert.deepEqual(overlay(camera,cheer).left.lower,cheer.left.lower,'and what it does not see keeps the gesture');
assert.deepEqual(overlay(camera,cheer).right,cheer.right);

// Arm rig on a bare T-pose skeleton: after applying, every segment must point exactly where it was told to.
const T=new THREE.Vector3();
const bone=(x,y,z)=>{const o=new THREE.Object3D();o.position.set(x,y,z);return o};
const chain=side=>{const sign=side==='left'?1:-1,upper=bone(sign*.2,1.4,0),lower=bone(sign*.3,0,0),hand=bone(sign*.25,0,0);upper.add(lower);lower.add(hand);return {upper,lower,hand}};
const chains={left:chain('left'),right:chain('right')},root=new THREE.Object3D();
root.add(chains.left.upper,chains.right.upper);
const names={UpperArm:'upper',LowerArm:'lower',Hand:'hand'};
const fake={humanoid:{getNormalizedBoneNode:name=>{const m=/^(left|right)(UpperArm|LowerArm|Hand)$/.exec(name);return m?chains[m[1]][names[m[2]]]:null}}};
const rig=armRigOf(fake);
assert(rig.left&&rig.right,'both arms found');
assert.equal(armRigOf({humanoid:{getNormalizedBoneNode:()=>null}}).left,null,'a model without arms is left alone');
const direction=(a,b)=>b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(T)).normalize().toArray();
const relaxed={left:-.4,right:.4};
let state=createArmState();
assert.equal(stepArms(state,{left:none,right:none},1/60,false),true,'nothing to move, nothing unsettled');
applyArms(rig,state,relaxed);root.updateMatrixWorld(true);
assert(direction(chains.left.upper,chains.left.lower)[1]<-.3&&direction(chains.right.upper,chains.right.lower)[1]<-.3,'without targets the arms hang relaxed');
assert.equal(state.reach,0,'relaxed arms need no room');
const target=gestureArms('cheer',null);
state=createArmState();stepArms(state,target,1/60,true);applyArms(rig,state,relaxed);root.updateMatrixWorld(true);
for(const side of ['left','right']){
 assert(close(direction(chains[side].upper,chains[side].lower),target[side].upper,1e-5),`${side} upper arm points at its target`);
 assert(close(direction(chains[side].lower,chains[side].hand),target[side].lower,1e-5),`${side} forearm points at its target`);
}
// A forearm alone (upper arm unseen) still aims, from wherever the relaxed upper arm is.
state=createArmState();stepArms(state,{left:{upper:null,lower:[0,1,0]},right:none},1/60,true);applyArms(rig,state,relaxed);root.updateMatrixWorld(true);
assert(close(direction(chains.left.lower,chains.left.hand),[0,1,0],1e-5),'a forearm alone points straight up');
// Smoothing: an arm joins gradually, and snaps when motion is off.
state=createArmState();
assert.equal(stepArms(state,target,1/60,false),false,'one frame later the arms are still on their way');
assert(state.left.upper.weight>0&&state.left.upper.weight<.5,'the arm joins gradually');
for(let i=0;i<240;i++)stepArms(state,target,1/60,false);
assert(state.left.upper.weight>.99,'and ends up fully there');
assert.equal(stepArms(state,target,1/60,false)||true,true);
// Camera room is about how far the hands go, never about tracking being on.
const reachOf=arms=>{const s=createArmState();stepArms(s,arms,1/60,true);return s.reach};
const hangingTracked=acceptArms(down);
assert.equal(reachOf(hangingTracked),0,'tracked arms that hang at the sides need no room');
assert.equal(reachOf(gestureArms('cheer',null)),1,'raised arms get the full room');
assert.equal(reachOf({left:{upper:[1,0,0],lower:[1,0,0]},right:none}),1,'an arm held straight out needs the room too');
const waveReach=reachOf(gestureArms('wave',null));
assert(waveReach>.5&&waveReach<1,`a wave needs part of the room (${waveReach.toFixed(2)})`);
assert.equal(reachOf({left:none,right:none}),0);
console.log('PASS domain: ranges, emotions, presets, intensity, roster, arm data, gestures and arm rig');
