import type {CSSProperties} from 'react';
import type {Character,CharacterId} from './characters';
import {prefetchModel,thumbUrl} from './models';

type Props={characters:readonly Character[];value:CharacterId;legend:string;onChange:(id:CharacterId)=>void};

/**
 * Character picker. Native radio buttons give arrow-key movement and the right semantics for free;
 * the thumbnail is the visible part and the model is prefetched as soon as someone points at or focuses it.
 */
export function Roster({characters,value,legend,onChange}:Props){
 return <fieldset className="roster">
  <legend className="sr-only">{legend}</legend>
  {characters.map(character=><label key={character.id} className="char" style={{'--tint':character.tint} as CSSProperties} onPointerEnter={()=>prefetchModel(character.file)}>
   <input type="radio" name="character" value={character.id} checked={character.id===value} onFocus={()=>prefetchModel(character.file)} onChange={()=>onChange(character.id)}/>
   <span className="thumb"><img src={thumbUrl(character.thumb)} alt="" width="64" height="64" draggable={false}/></span>
   <span className="char-name">{character.name}</span>
  </label>)}
 </fieldset>;
}
