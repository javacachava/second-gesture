const channels=(hex:string):[number,number,number]=>{
 const value=parseInt(hex.slice(1),16);
 return [value>>16&255,value>>8&255,value&255];
};

/** Linear mix of two #rrggbb colours. t=0 gives a, t=1 gives b. */
export function mix(a:string,b:string,t:number):string{
 const [ar,ag,ab]=channels(a),[br,bg,bb]=channels(b);
 const part=(from:number,to:number)=>Math.round(from+(to-from)*t).toString(16).padStart(2,'0');
 return `#${part(ar,br)}${part(ag,bg)}${part(ab,bb)}`;
}
