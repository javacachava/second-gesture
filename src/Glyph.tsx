import type {Pose} from './domain';

/** Small face pictogram drawn from a preset's own values, so each button shows what it does. */
export function Glyph({pose}:{pose:Pose}){
 const happy=pose.joy>50,sad=pose.sorrow>50,angry=pose.angry>50;
 const lid=Math.max(.6,3.2*(1-pose.blink/100));
 const stroke={fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round'} as const;
 return <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
  <rect x="3.5" y="4.5" width="21" height="19" rx="7" {...stroke}/>
  {happy
   ?<><path d="M8.5 13.4Q10.5 10.4 12.5 13.4" {...stroke}/><path d="M15.5 13.4Q17.5 10.4 19.5 13.4" {...stroke}/></>
   :<><ellipse cx="10.5" cy="12.4" rx="1.9" ry={lid} fill="currentColor"/><ellipse cx="17.5" cy="12.4" rx="1.9" ry={lid} fill="currentColor"/></>}
  {angry&&<><path d="M7.6 8.2L12.8 10" {...stroke}/><path d="M20.4 8.2L15.2 10" {...stroke}/></>}
  {sad&&<><path d="M7.6 10.2L12.8 8.4" {...stroke}/><path d="M20.4 10.2L15.2 8.4" {...stroke}/></>}
  {pose.smile>55
   ?<ellipse cx="14" cy="18.6" rx="3.2" ry={1+pose.smile*.03} fill="currentColor"/>
   :happy?<path d="M9.8 17.2Q14 22 18.2 17.2" {...stroke}/>
   :sad?<path d="M10 20Q14 16.4 18 20" {...stroke}/>
   :angry?<path d="M10.6 19H17.4" {...stroke}/>
   :<path d={`M10.5 18.4Q14 ${18.4+pose.smile*.09} 17.5 18.4`} {...stroke}/>}
 </svg>;
}
