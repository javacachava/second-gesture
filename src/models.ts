// Character files are fetched once and kept as bytes, so switching back to a character is instant.
// This module has no three.js import on purpose: the roster can prefetch without loading the 3D chunk.
const cache=new Map<string,Promise<ArrayBuffer>>();
const TIMEOUT_MS=20000;

export const modelUrl=(file:string)=>`${import.meta.env.BASE_URL}assets/models/${file}`;
export const thumbUrl=(file:string)=>`${import.meta.env.BASE_URL}assets/models/thumbs/${file}`;

export function loadModel(file:string):Promise<ArrayBuffer>{
 const known=cache.get(file);
 if(known)return known;
 // The request owns its abort timer, so one component unmounting never cancels a download another one awaits.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);
 const request=fetch(modelUrl(file),{signal:controller.signal})
  .then(response=>{if(!response.ok)throw new Error('Avatar unavailable');return response.arrayBuffer()})
  .finally(()=>clearTimeout(timer));
 cache.set(file,request);
 request.catch(()=>{if(cache.get(file)===request)cache.delete(file)});
 return request;
}

/** Warms the cache while the pointer or focus is on a character, before it is chosen. */
export function prefetchModel(file:string){
 loadModel(file).catch(()=>undefined);
}
