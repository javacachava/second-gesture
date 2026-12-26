import {Component,lazy,Suspense,useCallback,useEffect,useRef,useState,type CSSProperties,type ReactNode,type RefObject} from 'react';
import {Camera,CameraOff,Download,Hand,PartyPopper,PersonStanding,Play,RotateCcw,Square} from 'lucide-react';
import {characters,findCharacter,type CharacterId} from './characters';
import {mix} from './color';
import {accept,acceptArms,defaults,needsEmotions,presetOrder,presets,samePose,update,type Arms,type Locale,type Pose,type PresetId,type Tracked,type Values} from './domain';
import {Fallback} from './Fallback';
import {gestureOrder,type GestureId} from './gestures';
import {Glyph} from './Glyph';
import {thumbUrl} from './models';
import {Roster} from './Roster';
import type {RenderStatus} from './Scene';
import {useCamera} from './useCamera';

const AvatarScene=lazy(()=>import('./Scene').then(module=>({default:module.AvatarScene})));

class AvatarBoundary extends Component<{values:Values;label:string;tint:string;onStatus:(value:RenderStatus)=>void;children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error:unknown){if(import.meta.env.DEV)console.error('Avatar scene unavailable',error);this.props.onStatus('fallback2d')}
 render(){return this.state.failed?<Fallback values={this.props.values} label={this.props.label} tint={this.props.tint}/>:this.props.children}
}

const cameraMessages:Record<string,string>={
 'Camera off. Manual controls are available.':'Cámara apagada. Los controles manuales están disponibles.',
 'No face detected. Adjust the camera or use manual controls.':'No se detectó un rostro. Ajusta la cámara o usa los controles manuales.',
 'Face detected. Movement is processed locally; no video is saved or sent.':'Rostro detectado. El movimiento se procesa localmente; no se guarda ni envía video.',
 'Tracking stopped because this browser could not process the video. Manual controls remain available.':'El seguimiento se detuvo porque el navegador no pudo procesar el video. Los controles manuales siguen disponibles.',
 'Tracking stopped after a timeout. Manual controls remain available.':'El seguimiento se detuvo por tiempo de espera. Los controles manuales siguen disponibles.',
 'Loading the local tracking model…':'Cargando el modelo local de seguimiento…',
 'Waiting for camera permission…':'Esperando permiso para usar la cámara…',
 'Camera disconnected. Manual controls remain available.':'Cámara desconectada. Los controles manuales siguen disponibles.',
 'Camera on. Looking for a face…':'Cámara encendida. Buscando un rostro…',
 'Camera permission was denied. Manual controls remain available.':'Se denegó el permiso de cámara. Los controles manuales siguen disponibles.',
 'Camera or tracking model unavailable. Manual controls remain available.':'La cámara o el modelo de seguimiento no están disponibles. Los controles manuales siguen disponibles.',
 'Neutral position calibrated for this session.':'Posición neutral calibrada para esta sesión.',
 'Camera stopped when the page was hidden.':'La cámara se detuvo al ocultar la página.'
};

const REDUCED='(prefers-reduced-motion: reduce)';
const TWEEN_MS=280;
const DEMO_STEP_MS=1500;

function readHash():{locale:Locale;character:CharacterId}{
 const params=new URLSearchParams(location.hash.slice(1));
 return {locale:params.get('lang')==='en'?'en':'es',character:(findCharacter(params.get('model'))??characters[0]).id};
}

/** Idle motion (breathing, hair) runs only when it is welcome: no reduced-motion preference, page visible, stage on screen. */
function useLive(target:RefObject<HTMLElement|null>):boolean{
 const [live,setLive]=useState(()=>!matchMedia(REDUCED).matches&&!document.hidden);
 useEffect(()=>{
  const motion=matchMedia(REDUCED);
  let onScreen=true;
  const apply=()=>setLive(!motion.matches&&!document.hidden&&onScreen);
  const observer=new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;apply()});
  if(target.current)observer.observe(target.current);
  motion.addEventListener('change',apply);
  document.addEventListener('visibilitychange',apply);
  return()=>{observer.disconnect();motion.removeEventListener('change',apply);document.removeEventListener('visibilitychange',apply)};
 },[target]);
 return live;
}

// Colour-codes each control so the slider, its value and the character stay readable together.
type FaderKey='smile'|'blink'|'turn'|'tilt'|'strength';
const channel:Record<FaderKey,string>={smile:'var(--c-mouth)',blink:'var(--c-eyes)',turn:'var(--c-turn)',tilt:'var(--c-tilt)',strength:'var(--c-strength)'};

function Fader({id,name,min,max,unit,value,help,disabled,onChange}:{id:FaderKey;name:string;min:number;max:number;unit:string;value:number;help?:string;disabled?:boolean;onChange:(key:FaderKey,value:number)=>void}){
 const pct=(value-min)/(max-min)*100,bipolar=min<0;
 const style={'--ch':channel[id],'--lo':`${bipolar?Math.min(pct,50):0}%`,'--hi':`${bipolar?Math.max(pct,50):pct}%`} as CSSProperties;
 return <div className={disabled?'fader off':'fader'} style={style}>
  <label htmlFor={id}><i className="sw" aria-hidden="true"/>{name}</label>
  <output htmlFor={id}>{value}{unit}</output>
  <div className={`rail${bipolar?' bipolar':''}`}><input id={id} type="range" min={min} max={max} value={value} disabled={disabled} aria-describedby={help?`${id}-help`:undefined} onChange={event=>onChange(id,Number(event.target.value))}/></div>
  {help&&<p className="help" id={`${id}-help`}>{help}</p>}
 </div>;
}

export function App(){
 const [locale,setLocale]=useState<Locale>(()=>readHash().locale);
 const [characterId,setCharacterId]=useState<CharacterId>(()=>readHash().character);
 const [values,setValues]=useState<Values>(defaults);
 const [renderStatus,setRenderStatus]=useState<RenderStatus>('loading');
 const [expressions,setExpressions]=useState<string[]>([]);
 const [captureStatus,setCaptureStatus]=useState('');
 const [capturing,setCapturing]=useState(false);
 const [demoOn,setDemoOn]=useState(false);
 const [gesture,setGesture]=useState<GestureId>('rest');
 const [tracked,setTracked]=useState<Arms|null>(null);
 const artboard=useRef<HTMLDivElement>(null);
 const valuesRef=useRef(values);
 const tween=useRef(0);
 const demoTimer=useRef(0);
 const gestureBeforeDemo=useRef<GestureId|null>(null);
 const live=useLive(artboard);
 const character=findCharacter(characterId)??characters[0];
 const t=(es:string,en:string)=>locale==='es'?es:en;

 useEffect(()=>{valuesRef.current=values},[values]);
 useEffect(()=>{
  document.documentElement.lang=locale;
  document.title=locale==='es'?'Second Gesture — estudio de expresión':'Second Gesture — expression study';
  history.replaceState(null,'',`#lang=${locale}&model=${characterId}`);
 },[locale,characterId]);
 useEffect(()=>{
  const follow=()=>{const next=readHash();setLocale(next.locale);setCharacterId(next.character)};
  window.addEventListener('hashchange',follow);
  return()=>window.removeEventListener('hashchange',follow);
 },[]);
 useEffect(()=>()=>{cancelAnimationFrame(tween.current);clearTimeout(demoTimer.current)},[]);

 const stopDemo=useCallback(()=>{
  clearTimeout(demoTimer.current);demoTimer.current=0;setDemoOn(false);
  // The tour moves the arms too; leaving it puts them back where the person had them.
  if(gestureBeforeDemo.current!==null){setGesture(gestureBeforeDemo.current);gestureBeforeDemo.current=null}
 },[]);

 const onTracked=useCallback((next:Tracked)=>{
  cancelAnimationFrame(tween.current);
  setValues(previous=>accept({...previous,...next},previous));
 },[]);
 // Arms from the camera are validated like every other tracked value; anything malformed means "not seen".
 const onArms=useCallback((next:unknown)=>setTracked(acceptArms(next)),[]);
 const [cam,cameraVideo]=useCamera(onTracked,onArms);
 const onRender=useCallback((status:RenderStatus,names?:string[])=>{setRenderStatus(status);if(names)setExpressions(names)},[]);

 useEffect(()=>{
  if(!demoOn)return;
  const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')stopDemo()};
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[demoOn,stopDemo]);

 // Presets glide to their values; people who prefer reduced motion get the end state at once.
 function animateTo(target:Partial<Values>){
  cancelAnimationFrame(tween.current);
  if(matchMedia(REDUCED).matches){setValues(old=>accept({...old,...target},old));return}
  const from=valuesRef.current,keys=Object.keys(target) as (keyof Values)[],begin=performance.now();
  const step=(now:number)=>{
   const progress=Math.min(1,(now-begin)/TWEEN_MS),eased=1-Math.pow(1-progress,3);
   setValues(old=>{
    const next={...old};
    for(const key of keys){const to=target[key]??from[key];next[key]=progress>=1?to:Math.round(from[key]+(to-from[key])*eased)}
    return accept(next,old);
   });
   if(progress<1)tween.current=requestAnimationFrame(step);
  };
  tween.current=requestAnimationFrame(step);
 }
 function setValue(key:keyof Values,value:number){
  stopDemo();
  cancelAnimationFrame(tween.current);
  setValues(previous=>update(previous,key,value)||previous);
 }
 function choosePose(pose:Pose){stopDemo();animateTo(pose)}
 function chooseGesture(id:GestureId){stopDemo();gestureBeforeDemo.current=null;setGesture(id)}
 function chooseCharacter(id:CharacterId){
  if(id===characterId)return;
  stopDemo();
  if(renderStatus!=='fallback2d')setRenderStatus('loading');
  setCharacterId(id);
 }
 function changeLocale(){if(cam.busy())cam.stop();setLocale(old=>old==='es'?'en':'es')}
 function startCamera(){stopDemo();void cam.start()}

 // A short tour of the character's range, started by the person and stoppable at any time.
 function playDemo(){
  const emotive=character.emotions&&renderStatus==='model';
  const calm=presets.neutral;
  type Step={pose:Pose;arms:GestureId};
  const steps:Step[]=[
   {pose:calm,arms:'rest'},
   ...(emotive?[{pose:presets.joy,arms:'rest' as const}]:[]),
   {pose:presets.open,arms:'wave'},
   {pose:{...calm,turn:24,tilt:-6,smile:15},arms:'wave'},
   ...(emotive?[{pose:presets.sorrow,arms:'rest' as const},{pose:presets.angry,arms:'rest' as const}]:[]),
   {pose:{...calm,blink:100,turn:-18},arms:'rest'},
   {pose:presets.soft,arms:'cheer'},
   {pose:calm,arms:'rest'}
  ];
  gestureBeforeDemo.current=gesture;
  setDemoOn(true);
  let index=0;
  const next=()=>{
   if(index>=steps.length){stopDemo();return}
   const step=steps[index++];
   animateTo(step.pose);setGesture(step.arms);
   demoTimer.current=window.setTimeout(next,DEMO_STEP_MS);
  };
  next();
 }

 const presetNames:Record<PresetId,string>={neutral:t('Neutral','Neutral'),joy:t('Alegría','Joy'),open:t('Boca abierta','Open mouth'),sorrow:t('Tristeza','Sorrow'),angry:t('Enojo','Anger'),soft:t('Suave','Soft')};
 const visiblePresets=presetOrder.filter(id=>character.emotions||!needsEmotions.has(id));
 const gestureNames:Record<GestureId,string>={rest:t('Reposo','Rest'),wave:t('Saludo','Wave'),cheer:t('Celebrar','Cheer')};
 const gestureIcons={rest:PersonStanding,wave:Hand,cheer:PartyPopper};
 // Arms count as camera-driven only while the camera is on and the pose model currently sees them.
 const armsLive=cam.camera.active&&cam.armsState==='seen';
 const armsSource=armsLive?'camera':gesture!=='rest'?'gesture':'none';
 const label=cam.camera.active&&(cam.camera.detected||armsLive)
  ?armsLive
   ?t(`${character.name}: personaje 3D ajustado por el movimiento local de tu rostro y tus brazos`,`${character.name}: 3D character adjusted by your local face and arm movement`)
   :t(`${character.name}: personaje 3D ajustado por movimiento facial local`,`${character.name}: 3D character adjusted by local face movement`)
  :t(`${character.name}: personaje 3D ajustado con controles manuales`,`${character.name}: 3D character adjusted by manual controls`);
 const cameraOn=cam.camera.active||cam.camera.loading;
 // What the arm option is doing right now, in words. An error stays visible until the camera is restarted.
 const armsNote=cam.armsState==='error'
  ?t('No se pudo cargar el seguimiento de brazos. La cara sigue funcionando; detén la cámara y vuelve a iniciarla para reintentar.','Arm tracking could not load. The face keeps working; stop the camera and start it again to retry.')
  :!cam.arms
   ?t('Solo la cara. Activar los brazos descarga unos 6 MB más, una sola vez.','Face only. Turning arms on downloads about 6 MB more, once.')
   :!cameraOn
    ?t('Se activan al iniciar la cámara: unos 6 MB más, una sola vez.','They start with the camera: about 6 MB more, once.')
    :{
      off:t('Cargando el modelo de brazos…','Loading the arm model…'),
      loading:t('Cargando el modelo de brazos…','Loading the arm model…'),
      unseen:t('No veo tus brazos. Siéntate un poco más atrás o levanta una mano.','I cannot see your arms. Sit a little further back or raise a hand.'),
      seen:t('Brazos detectados. Se procesan solo en este navegador.','Arms detected. They are processed only in this browser.'),
      error:''
     }[cam.armsState];
 const meta={
  loading:t('Cargando modelo…','Loading model…'),
  model:`${character.kind[locale]} · CC0`,
  fallback3d:t('No se pudo cargar · alternativa abstracta','Could not load · abstract fallback'),
  fallback2d:t('Vista 2D','2D view')
 }[renderStatus];
 const announce={
  loading:t(`Cargando ${character.name}…`,`Loading ${character.name}…`),
  model:t(`${character.name} listo`,`${character.name} ready`),
  fallback3d:t('No se pudo cargar el modelo; se muestra una alternativa abstracta.','The model could not load; an abstract fallback is shown.'),
  fallback2d:t('Se muestra la vista 2D.','The 2D view is shown.')
 }[renderStatus];

 async function capture(){
  if(capturing||renderStatus==='loading')return;
  setCapturing(true);setCaptureStatus(t('Preparando tu retrato local…','Preparing your local portrait…'));
  let svgUrl='';
  try{
   const output=document.createElement('canvas');output.width=900;output.height=1100;
   const ctx=output.getContext('2d');
   if(!ctx||!artboard.current)throw Error('Canvas unavailable');
   const backdrop=ctx.createRadialGradient(450,400,40,450,560,860);
   backdrop.addColorStop(0,mix(character.tint,'#0d0f11',.58));backdrop.addColorStop(.6,mix(character.tint,'#0d0f11',.84));backdrop.addColorStop(1,'#0b0d0f');
   ctx.fillStyle=backdrop;ctx.fillRect(0,0,900,1100);
   const frame={x:30,y:75,w:840,h:850};
   // The character is drawn on its own layer so its lower edge can fade out, as it does on screen.
   const layer=document.createElement('canvas');layer.width=frame.w;layer.height=frame.h;
   const lctx=layer.getContext('2d');
   if(!lctx)throw Error('Canvas unavailable');
   const canvas=artboard.current.querySelector<HTMLCanvasElement>('.three-stage canvas');
   const fallback=artboard.current.querySelector<SVGElement>('#avatar-fallback');
   if(canvas&&renderStatus!=='fallback2d'){
    // Cover-fit the centred part of the live canvas into the portrait frame.
    const scale=Math.max(frame.w/canvas.width,frame.h/canvas.height),sw=frame.w/scale,sh=frame.h/scale;
    lctx.drawImage(canvas,(canvas.width-sw)/2,(canvas.height-sh)/2,sw,sh,0,0,frame.w,frame.h);
   }else if(fallback){
    const copy=fallback.cloneNode(true) as SVGElement;copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
    svgUrl=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}));
    const image=new Image();image.src=svgUrl;await image.decode();lctx.drawImage(image,45,62,750,825);
   }else throw Error('Character unavailable');
   const fade=lctx.createLinearGradient(0,frame.h*.78,0,frame.h);
   fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(1,'rgba(0,0,0,1)');
   lctx.globalCompositeOperation='destination-out';lctx.fillStyle=fade;lctx.fillRect(0,0,frame.w,frame.h);
   ctx.drawImage(layer,frame.x,frame.y);
   ctx.strokeStyle='rgba(236,239,241,.3)';ctx.lineWidth=1.5;ctx.strokeRect(frame.x,frame.y,frame.w,frame.h);
   ctx.fillStyle='#eceff1';ctx.font='600 17px Archivo,system-ui,sans-serif';
   ctx.fillText(t('second gesture · estudio de expresión','second gesture · expression study'),32,48);
   ctx.fillStyle='#9aa5ac';ctx.font='500 16px Archivo,system-ui,sans-serif';
   ctx.fillText(`${character.name} · ${cam.camera.active?t('controles de cámara · local','camera controls · local'):t('controles manuales · sin seguimiento','manual controls · no tracking')}`,32,985);
   const blob=await new Promise<Blob>((resolve,reject)=>output.toBlob(value=>value?resolve(value):reject(Error('Image unavailable')),'image/png'));
   const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='second-gesture-portrait.png';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   setCaptureStatus(t('Retrato preparado para descargar como PNG local.','Portrait prepared as a local PNG download.'));
  }catch{
   setCaptureStatus(t('No se pudo crear el retrato en este navegador. Tu expresión no cambió.','The portrait could not be created in this browser. Your expression is unchanged.'));
  }finally{if(svgUrl)URL.revokeObjectURL(svgUrl);setCapturing(false)}
 }

 return <>
  <a className="skip" href="#main">{t('Saltar al contenido','Skip to content')}</a>
  <header className="bar">
   <h1 className="brand"><img src={`${import.meta.env.BASE_URL}logo.svg`} alt=""/><span>second gesture</span><small>{t('Estudio de expresión','Expression study')}</small></h1>
   <p className="review-note" role="note">{t('Revisión local · sin cuenta ni servidor','Local review · no account or server')}</p>
   <div className="bar-end">
    <span className="status" data-state={cam.camera.loading?'loading':cam.camera.active?'on':'manual'}><i aria-hidden="true"/>{cam.camera.loading?t('Cargando','Loading'):cam.camera.active?t('Cámara encendida','Camera on'):t('Modo manual','Manual mode')}</span>
    {import.meta.env.DEV&&<a className="dev-link" href={`https://oliverascencio.com/${locale==='en'?'en/':''}work/second-gesture/`}>{t('Caso en el portafolio','Portfolio case')}</a>}
    <button type="button" className="language-switch" onClick={changeLocale} aria-label={t('EN: Read in English','ES: Leer en español')}>{locale==='es'?'EN':'ES'}</button>
   </div>
  </header>
  <main id="main" className="workspace" style={{'--tint':character.tint} as CSSProperties}>
   <Roster characters={characters} value={characterId} legend={t('Personaje','Character')} onChange={chooseCharacter}/>
   <section className="stage" aria-label={t('Estudio del personaje','Character studio')}>
    <div className="artboard" ref={artboard}>
     <div className="backdrop" aria-hidden="true"/>
     <img className="ghost" data-hidden={renderStatus!=='loading'} src={thumbUrl(character.thumb)} alt="" aria-hidden="true" draggable={false}/>
     {renderStatus==='fallback2d'
      ?<Fallback values={values} label={label} tint={character.tint}/>
      :<div className="three-stage" data-state={renderStatus} data-expressions={expressions.join(',')} data-gesture={gesture} data-arms={armsSource} role="img" aria-label={label}>
        <AvatarBoundary values={values} label={label} tint={character.tint} onStatus={onRender}>
         <Suspense fallback={null}><AvatarScene values={values} label={label} character={character} live={live} arms={tracked} gesture={gesture} onStatus={onRender}/></Suspense>
        </AvatarBoundary>
       </div>}
     <div className="plate" data-state={renderStatus}>
      <h2 className="plate-name">{character.name}</h2>
      <p className="plate-meta">{meta}</p>
     </div>
     <div className="toolbar" role="group" aria-label={t('Acciones del estudio','Studio actions')}>
      <button type="button" className="tool" aria-label={demoOn?t('Detener demostración','Stop demo'):t('Reproducir demostración','Play demo')} disabled={renderStatus==='loading'} onClick={()=>demoOn?stopDemo():playDemo()}>{demoOn?<Square size={15} aria-hidden="true"/>:<Play size={15} aria-hidden="true"/>}<span>{demoOn?t('Detener','Stop'):t('Demostración','Demo')}</span></button>
      <button type="button" className="tool" aria-label={t('Restablecer expresión','Reset expression')} onClick={()=>choosePose(defaults)}><RotateCcw size={15} aria-hidden="true"/><span>{t('Restablecer','Reset')}</span></button>
      <button type="button" className="tool" aria-label={t('Descargar retrato · PNG','Download portrait · PNG')} disabled={renderStatus==='loading'||capturing} onClick={()=>{void capture()}}><Download size={15} aria-hidden="true"/><span>{t('Retrato · PNG','Portrait · PNG')}</span></button>
     </div>
    </div>
    <div className="dock">
     <div className="presets" role="group" aria-label={t('Expresiones predeterminadas','Expression presets')}>
      {visiblePresets.map(id=><button key={id} type="button" className="chip" aria-pressed={samePose(values,presets[id])} onClick={()=>choosePose(presets[id])}><Glyph pose={presets[id]}/>{presetNames[id]}</button>)}
     </div>
     <p className="dock-note" role="status" aria-live="polite">{captureStatus||t('Ninguna imagen se guarda automáticamente.','No image is saved automatically.')}</p>
    </div>
   </section>
   <aside id="controls" className="inspector" aria-labelledby="controls-title">
    <h2 id="controls-title" className="sr-only">{t('Controles de expresión','Expression controls')}</h2>
    <section className="group" aria-labelledby="expression-title">
     <h3 id="expression-title">{t('Expresión','Expression')}</h3>
     <Fader id="smile" name={t('Boca','Mouth')} min={0} max={100} unit="%" value={values.smile} onChange={setValue}/>
     <Fader id="blink" name={t('Cierre de ojos','Eye closure')} min={0} max={100} unit="%" value={values.blink} disabled={!character.eyes} help={character.eyes?undefined:t('Las gafas tapan los ojos de este personaje.','The goggles hide this character\u2019s eyes.')} onChange={setValue}/>
     <Fader id="strength" name={t('Intensidad','Intensity')} min={0} max={100} unit="%" value={values.strength} help={t('Cuánto responden boca, ojos y emoción a los controles y a la cámara.','How strongly mouth, eyes and emotion follow the controls and the camera.')} onChange={setValue}/>
    </section>
    <section className="group" aria-labelledby="orientation-title">
     <h3 id="orientation-title">{t('Orientación','Orientation')}</h3>
     <Fader id="turn" name={t('Giro','Turn')} min={-35} max={35} unit="°" value={values.turn} onChange={setValue}/>
     <Fader id="tilt" name={t('Inclinación','Tilt')} min={-20} max={20} unit="°" value={values.tilt} onChange={setValue}/>
    </section>
    <section className="group" aria-labelledby="arms-title">
     <h3 id="arms-title">{t('Brazos','Arms')}<span>{t('gesto manual','manual gesture')}</span></h3>
     <div className="gestures" role="group" aria-label={t('Gestos de brazos','Arm gestures')}>
      {gestureOrder.map(id=>{
       const Icon=gestureIcons[id];
       return <button key={id} type="button" className="chip" aria-pressed={gesture===id} disabled={renderStatus!=='model'} onClick={()=>chooseGesture(id)}><Icon size={18} strokeWidth={1.75} aria-hidden="true"/>{gestureNames[id]}</button>;
      })}
     </div>
     <p className="help">{renderStatus==='model'
      ?t('Los brazos suben y la cámara se aleja para que se vean. Con la cámara encendida, tus propios brazos mandan.','The arms rise and the camera backs away so they stay in view. With the camera on, your own arms take over.')
      :t('Los gestos necesitan el personaje 3D.','Gestures need the 3D character.')}</p>
    </section>
    <section className="group camera" aria-labelledby="tracking-title">
     <h3 id="tracking-title">{t('Cámara','Camera')}<span>{t('opcional · solo local','optional · local only')}</span></h3>
     <p>{t('Se inicia solo con tu permiso. El video se procesa en este navegador; no se graba ni se envía. El modelo local pesa unos 15 MB la primera vez.','It starts only with your permission. Video is processed in this browser; it is never recorded or sent. The local model is about 15 MB the first time.')}</p>
     <div className="camera-actions">
      <button type="button" className="btn primary" disabled={cam.camera.active||cam.camera.loading} onClick={startCamera}><Camera size={15} aria-hidden="true"/>{t('Iniciar cámara','Start camera')}</button>
      <button type="button" className="btn" disabled={!cam.camera.active&&!cam.camera.loading} onClick={()=>cam.stop()}><CameraOff size={15} aria-hidden="true"/>{t('Detener cámara','Stop camera')}</button>
      <button type="button" className="btn" disabled={!cam.camera.active||!cam.camera.detected} onClick={()=>cam.calibrate()}>{t('Calibrar posición neutral','Calibrate neutral position')}</button>
     </div>
     <label className="preview-toggle"><input type="checkbox" checked={cam.preview} disabled={!cam.camera.active} onChange={event=>cam.setPreview(event.target.checked)}/>{t('Mostrar vista previa de cámara','Show camera preview')}</label>
     <label className="preview-toggle"><input id="follow-arms" type="checkbox" checked={cam.arms} disabled={cam.armsState==='error'} aria-describedby="arms-status" onChange={event=>cam.setArms(event.target.checked)}/>{t('Seguir también mis brazos','Also follow my arms')}</label>
     <p id="arms-status" className="arms-note" role="status" aria-live="polite">{armsNote}</p>
     <video ref={cameraVideo} id="camera-preview" autoPlay muted playsInline hidden={!cam.camera.active||!cam.preview} aria-label={t('Vista previa local opcional de cámara','Optional local camera preview')}/>
     <p id="camera-status" role="status" aria-live="polite">{locale==='es'?(cameraMessages[cam.status]||cam.status):cam.status}</p>
    </section>
    <p className="credits">{renderStatus==='fallback3d'||renderStatus==='fallback2d'
     ?t('Alternativa abstracta. No representa a una persona.','Abstract fallback. It is not a likeness of a person.')
     :t(`Personaje: ${character.name}, serie 100Avatars (CC0). No representa a una persona.`,`Character: ${character.name}, from the 100Avatars series (CC0). It is not a likeness of a person.`)} <a href={`${import.meta.env.BASE_URL}assets/models/CREDITS.md`}>{t('Créditos y licencia','Credits and license')}</a></p>
   </aside>
  </main>
  <p className="sr-only" role="status">{announce}</p>
 </>;
}
