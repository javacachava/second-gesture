import type {Locale} from './domain';

export type CharacterId='juanita'|'cyberpal'|'vladi'|'cutemoth'|'kiba'|'polybot';

export type Character={
 id:CharacterId;
 name:string;
 /** Short description shown under the name, per language. */
 kind:Record<Locale,string>;
 file:string;
 thumb:string;
 /** Accent colour: it tints the backdrop, the rim light and the active controls. */
 tint:string;
 /** True when the model has happy, sad, angry and relaxed shapes besides mouth and blink. */
 emotions:boolean;
 /** False when something such as a visor hides the eyes, so the blink control would have nothing to show. */
 eyes:boolean;
 /** Radians each arm hangs away from the vertical once relaxed (measured on the loaded model). */
 arm:number;
 /** Framing multiplier on the shared head size (ears or antennae can fool the automatic fit). */
 zoom:number;
 /** World units to move the framed model up (positive) or down. */
 lift:number;
};

/**
 * Six CC0 characters from the Open Source Avatars registry (100Avatars series, rounds R1 and R3).
 * Provenance, licence text and the changes made to each file are in public/assets/models/CREDITS.md.
 */
export const characters:readonly Character[]=[
 {id:'juanita',name:'Juanita',kind:{es:'Chibi de pelo rosa',en:'Pink-haired chibi'},file:'juanita.vrm',thumb:'juanita.webp',tint:'#f28bb6',emotions:true,eyes:true,arm:0.22,zoom:1,lift:0},
 {id:'cyberpal',name:'Cyberpal',kind:{es:'Chico con gafas',en:'Kid with goggles'},file:'cyberpal.vrm',thumb:'cyberpal.webp',tint:'#5cc8ff',emotions:true,eyes:false,arm:0.22,zoom:1,lift:0},
 {id:'vladi',name:'Vladi',kind:{es:'Joven vampiro',en:'Young vampire'},file:'vladi.vrm',thumb:'vladi.webp',tint:'#e5566d',emotions:true,eyes:true,arm:0.26,zoom:0.8,lift:0},
 {id:'cutemoth',name:'Cute Moth',kind:{es:'Polilla',en:'Moth'},file:'cutemoth.vrm',thumb:'cutemoth.webp',tint:'#d79bff',emotions:true,eyes:true,arm:0.3,zoom:0.55,lift:0.55},
 {id:'kiba',name:'Kiba',kind:{es:'Perro',en:'Dog'},file:'kiba.vrm',thumb:'kiba.webp',tint:'#f0b04c',emotions:true,eyes:true,arm:0.26,zoom:1,lift:0},
 {id:'polybot',name:'Polybot',kind:{es:'Robot',en:'Robot'},file:'polybot.vrm',thumb:'polybot.webp',tint:'#7fe0b6',emotions:false,eyes:true,arm:0.55,zoom:1,lift:0}
];

export const findCharacter=(id:string|null|undefined):Character|undefined=>characters.find(character=>character.id===id);
