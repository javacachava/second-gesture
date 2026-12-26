import {effective,type Values} from './domain';
import {mix} from './color';

/** Flat 2D character used only when WebGL is unavailable. It keeps the same controls working. */
export function Fallback({values,label,tint}:{values:Values;label:string;tint:string}){
 const v=effective(values);
 const skin=tint,body=mix(tint,'#0d0f11',.55),hair=mix(tint,'#0d0f11',.7),ink='#14181b';
 const eye=Math.max(.5,9*(1-v.blink/100));
 return <svg id="avatar-fallback" role="img" aria-label={label} viewBox="0 0 300 330" xmlns="http://www.w3.org/2000/svg">
  <g style={{transformOrigin:'150px 155px',transform:`rotate(${v.tilt}deg) scaleX(${1-Math.abs(v.turn)/180})`}}>
   <path d="M58 330Q66 247 113 241H187Q234 247 242 330Z" fill={body}/>
   <rect x="130" y="198" width="40" height="63" rx="18" fill={mix(skin,'#0d0f11',.12)}/>
   <ellipse cx="150" cy="140" rx="83" ry="101" fill={skin} stroke={ink} strokeWidth="3"/>
   <path d="M69 135Q55 34 138 27Q221 20 232 116Q198 83 176 62Q143 105 69 135" fill={hair}/>
   <ellipse cx="119" cy="143" rx="9" ry={eye} fill={ink}/>
   <ellipse cx="181" cy="143" rx="9" ry={eye} fill={ink}/>
   <ellipse cx="150" cy="191" rx="17" ry={Math.max(.5,v.smile*.12)} fill={ink}/>
   <path d={`M128 190Q150 ${190+v.smile*.3+v.joy*.2-v.sorrow*.18} 172 190`} stroke={ink} fill="none" strokeWidth="4" strokeLinecap="round"/>
  </g>
 </svg>;
}
