import {z} from 'zod';

export type Locale='es'|'en';

const percent=z.number().min(0).max(100).finite();

/**
 * Everything the studio can change about a character.
 * smile drives the mouth opening; joy, sorrow, angry and fun are the emotion shapes some characters have.
 */
export const valuesSchema=z.object({
 smile:percent,
 blink:percent,
 turn:z.number().min(-35).max(35).finite(),
 tilt:z.number().min(-20).max(20).finite(),
 strength:percent,
 joy:percent,
 sorrow:percent,
 angry:percent,
 fun:percent
}).strict();
export type Values=z.infer<typeof valuesSchema>;
/** A pose is a set of values without the global intensity. */
export type Pose=Omit<Values,'strength'>;
/** The only channels a face tracker may write. It never touches emotions or intensity. */
export type Tracked=Pick<Values,'smile'|'blink'|'turn'|'tilt'>;

export const defaults:Values={smile:30,blink:0,turn:0,tilt:0,strength:100,joy:0,sorrow:0,angry:0,fun:0};

const calm:Pose={smile:0,blink:0,turn:0,tilt:0,joy:0,sorrow:0,angry:0,fun:0};
export type PresetId='neutral'|'joy'|'open'|'sorrow'|'angry'|'soft';
export const presetOrder:readonly PresetId[]=['neutral','joy','open','sorrow','angry','soft'];
export const presets:Record<PresetId,Pose>={
 neutral:calm,
 joy:{...calm,joy:100,tilt:4},
 open:{...calm,smile:80,turn:-12,tilt:5},
 sorrow:{...calm,sorrow:100,blink:25,turn:6,tilt:-6},
 angry:{...calm,angry:100,turn:-8},
 soft:{...calm,smile:45,blink:35,turn:12,tilt:-6,fun:60}
};
/** These presets only read well on characters that have emotion shapes. */
export const needsEmotions:ReadonlySet<PresetId>=new Set<PresetId>(['joy','sorrow','angry']);

/** Intensity scales the expression channels, not the head orientation. */
export function effective(values:Values):Values{
 const scale=values.strength/100;
 return {...values,smile:values.smile*scale,blink:values.blink*scale,joy:values.joy*scale,sorrow:values.sorrow*scale,angry:values.angry*scale,fun:values.fun*scale};
}

export function update(values:Values,key:keyof Values,value:number):Values|null{
 const result=valuesSchema.safeParse({...values,[key]:value});
 return result.success?result.data:null;
}

/** Runs the same validation for tweened or tracked values and keeps the previous state if it fails. */
export function accept(next:unknown,fallback:Values):Values{
 const result=valuesSchema.safeParse(next);
 return result.success?result.data:fallback;
}

export function samePose(values:Values,pose:Pose):boolean{
 return (Object.keys(pose) as (keyof Pose)[]).every(key=>values[key]===pose[key]);
}

/**
 * Where the arms point. Directions only, as unit vectors in stage space: x to the right of the picture,
 * y up, z toward the viewer. Every character keeps its own arm lengths, so a direction fits any model.
 * null means that part is not in view (or not asked for) and rests relaxed.
 */
export type Vec3=readonly [number,number,number];
export type ArmParts={upper:Vec3|null;lower:Vec3|null};
export type Arms={left:ArmParts;right:ArmParts};

const unit=z.tuple([z.number().finite(),z.number().finite(),z.number().finite()])
 .refine(([x,y,z])=>Math.abs(Math.hypot(x,y,z)-1)<.02,{message:'Direction must be a unit vector'});
const parts=z.object({upper:unit.nullable(),lower:unit.nullable()}).strict();
export const armsSchema=z.object({left:parts,right:parts}).strict();

/** Same validation for tracked and generated arms: anything malformed is dropped and the arms relax. */
export function acceptArms(next:unknown):Arms|null{
 const result=armsSchema.safeParse(next);
 return result.success?result.data:null;
}
