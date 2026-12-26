import {chromium,firefox,webkit} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const base=process.env.GESTURE_ORIGIN || 'http://127.0.0.1:4334';
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^(SNAP|GTK_|GDK_|GIO_|LD_)/.test(key)));
const chrome=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/google-chrome',args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const mockWorker=`let visible=true,values={smile:20,blink:10,turn:0,tilt:0};onmessage=e=>{const d=e.data;if(d.type==='init')postMessage({type:'ready'});else if(d.type==='test-set'){visible=d.visible;values=d.values||values}else if(d.type==='frame'){d.frame.close();postMessage({type:'result',values:visible?values:null})}};`;

// The same stand-in worker, answering the way the real one does for arms: it reports the pose model's state and sends arm directions.
const mockArmWorker=`const U=(x,y,z)=>{const l=Math.hypot(x,y,z);return [x/l,y/l,z/l]};
const poses={raised:{left:{upper:U(.8,.6,0),lower:U(.4,.9,0)},right:{upper:U(-.8,.6,0),lower:U(-.4,.9,0)}},hanging:{left:{upper:U(.1,-1,0),lower:U(.1,-1,.1)},right:{upper:U(-.1,-1,0),lower:U(-.1,-1,.1)}}};
let visible=true,values={smile:20,blink:10,turn:0,tilt:0},arms=null,want=false;
onmessage=e=>{const d=e.data;
 if(d.type==='init'){want=d.arms===true;postMessage({type:'ready'});if(want){postMessage({type:'arms-state',state:'loading'});setTimeout(()=>postMessage({type:'arms-state',state:'ready'}),60)}}
 else if(d.type==='arms'){want=d.on===true;postMessage({type:'arms-state',state:want?'ready':'off'})}
 else if(d.type==='test-set'){if('visible' in d)visible=d.visible;if(d.values)values=d.values;if('pose' in d)arms=d.pose?poses[d.pose]:null;if(d.fail)postMessage({type:'arms-state',state:'error'})}
 else if(d.type==='frame'){d.frame.close();postMessage({type:'result',values:visible?values:null,arms:want?arms:undefined})}};`;

const roster=[['juanita','Juanita'],['cyberpal','Cyberpal'],['vladi','Vladi'],['cutemoth','Cute Moth'],['kiba','Kiba'],['polybot','Polybot']];
const PNG='89504e470d0a1a0a';
const external=requests=>requests.filter(r=>r.method!=='GET'||(/^https?:/.test(r.url)&&!r.url.startsWith(base+'/')));
const showing=async(page,name)=>{
 await page.locator('.plate-name').filter({hasText:name}).waitFor({timeout:30000});
 await page.locator('.plate[data-state="model"]').waitFor({timeout:30000});
};
const open=async(browser,options={})=>{
 const context=await browser.newContext({reducedMotion:'reduce',...options}),page=await context.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push({url:r.url(),method:r.method()}));
 return {context,page,errors,requests};
};

try {
 // Layout, axe, requests and the manual controls at seven widths.
 for (const width of [320,360,390,430,768,1440,1920]) {
  const {context:c,page:p,errors,requests}=await open(chrome,{viewport:{width,height:900},acceptDownloads:true});
  await c.addInitScript(()=>{window.__cameraCalls=0;if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.__cameraCalls++;throw Error('Unexpected camera request')}});
  await p.goto(base,{waitUntil:'networkidle'});await showing(p,'Juanita');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${width}: overflow`);
  assert.equal(await p.evaluate(()=>window.__cameraCalls),0);assert(!requests.some(r=>r.url.includes('/tracking/')),'tracking must be lazy');
  assert.deepEqual(external(requests),[]);assert.deepEqual(errors,[]);
  assert.equal(await p.getByRole('button',{name:'Detener cámara'}).isDisabled(),true);
  assert.equal(await p.locator('.char input').count(),6,`${width}: six characters to pick from`);
  if([390,1440].includes(width)) {
   const a=await new AxeBuilder({page:p}).analyze();assert.deepEqual(a.violations.map(v=>v.id),[],`${width}: axe`);
   await p.screenshot({path:`evidence/second-gesture-vite-${width}.png`,fullPage:true});
   const canvas=p.locator('.three-stage canvas');const before=await canvas.screenshot();await p.locator('#blink').fill('100');
   await p.waitForTimeout(250);const after=await canvas.screenshot();assert(!before.equals(after),'blink must alter rendered avatar');
   await p.locator('#turn').fill('30');await p.waitForTimeout(250);assert(!after.equals(await canvas.screenshot()),'turn must alter rendered avatar');
   const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Descargar retrato · PNG'}).click()]);
   const png=await readFile(await download.path());assert.equal(download.suggestedFilename(),'second-gesture-portrait.png');assert.equal(png.toString('hex',0,8),PNG);assert.equal(png.readUInt32BE(16),900);assert.equal(png.readUInt32BE(20),1100);
   await p.getByRole('button',{name:'EN: Read in English'}).click();assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');await p.getByRole('button',{name:'Start camera'}).waitFor();assert.match(await p.title(),/expression study/i);
  }
  await c.close();console.log(`PASS Chromium ${width}: local manual studio, layout${[390,1440].includes(width)?', axe, movement, PNG and English':''}`);
 }

 // Every bundled character loads, shows its own thumbnail, blinks, moves its mouth and reacts to the presets it supports.
 {
  const {context:c,page:p,errors,requests}=await open(chrome,{viewport:{width:1440,height:900}});
  await p.goto(base,{waitUntil:'networkidle'});await showing(p,'Juanita');
  assert.equal(await p.locator('.char input:checked').getAttribute('value'),'juanita','the first character is the default');
  await p.waitForFunction(()=>{const images=[...document.querySelectorAll('.thumb img')];return images.length===6&&images.every(i=>i.complete&&i.naturalWidth>0)});
  const canvas=p.locator('.three-stage canvas'),reset=()=>p.getByRole('button',{name:'Restablecer expresión'}).click();
  for(const [id,name] of roster){
   await p.getByRole('radio',{name}).check();await showing(p,name);
   assert((await p.evaluate(()=>location.hash)).includes(`model=${id}`),`${name}: address records the character`);
   const shapes=(await p.locator('.three-stage').getAttribute('data-expressions')).split(',');
   assert(shapes.includes('blink')&&shapes.includes('aa'),`${name}: blink and mouth shapes (${shapes})`);
   assert.equal(await p.getByRole('button',{name:'Alegría'}).count(),id==='polybot'?0:1,`${name}: emotion presets only where the model has them`);
   await reset();await p.waitForTimeout(250);const rest=await canvas.screenshot();
   if(id==='cyberpal'){
    // The visor hides the eyes, so the control says so instead of doing nothing.
    assert.equal(await p.locator('#blink').isDisabled(),true,`${name}: blink control is off`);assert.match(await p.locator('#blink-help').textContent(),/gafas/i);
   }else{
    assert.equal(await p.locator('#blink').isEnabled(),true,`${name}: blink control is on`);
    await p.locator('#blink').fill('100');await p.waitForTimeout(250);assert(!rest.equals(await canvas.screenshot()),`${name}: blink alters the render`);
   }
   await reset();await p.locator('#smile').fill('100');await p.waitForTimeout(250);assert(!rest.equals(await canvas.screenshot()),`${name}: mouth alters the render`);
   if(id!=='polybot'){await reset();await p.getByRole('button',{name:'Alegría'}).click();await p.waitForTimeout(250);assert(!rest.equals(await canvas.screenshot()),`${name}: joy alters the render`)}
   console.log(`  ok ${name}: ${shapes.length} expression shapes`);
  }
  // Each file is fetched once however often the picker returns to it.
  await p.getByRole('radio',{name:'Juanita'}).check();await showing(p,'Juanita');
  for(const [id] of roster) assert.equal(requests.filter(r=>r.url.endsWith(`/assets/models/${id}.vrm`)).length,1,`${id}.vrm requested once`);
  assert.deepEqual(external(requests),[]);assert.deepEqual(errors,[]);
  // Arrow keys move through the native radio group.
  await p.getByRole('radio',{name:'Juanita'}).focus();await p.keyboard.press('ArrowDown');await showing(p,'Cyberpal');
  // Picking quickly through every character ends on the last one without errors.
  for(const [,name] of roster) await p.getByRole('radio',{name}).check();
  await showing(p,'Polybot');assert.deepEqual(errors,[]);
  await c.close();console.log('PASS six characters: thumbnails, models, blink, mouth, presets, cache and keyboard');
 }

 // The address keeps language and character, and the language switch keeps the character.
 {
  const {context:c,page:p,errors}=await open(chrome,{viewport:{width:1280,height:800}});
  await p.goto(`${base}/#lang=en&model=kiba`);await showing(p,'Kiba');
  assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');await p.getByRole('button',{name:'Start camera'}).waitFor();
  await p.getByRole('button',{name:'ES: Leer en español'}).click();await p.getByRole('button',{name:'Iniciar cámara'}).waitFor();
  assert.equal(await p.evaluate(()=>location.hash),'#lang=es&model=kiba');await showing(p,'Kiba');
  await p.goto(`${base}/#lang=es&model=unknown`);await p.reload();await showing(p,'Juanita');
  assert.deepEqual(errors,[]);await c.close();console.log('PASS address: language and character survive reloads and the switch');
 }

 // The tour is started by the person, plays through expressions and stops on Escape.
 {
  const {context:c,page:p,errors}=await open(chrome,{viewport:{width:1280,height:800}});
  await p.goto(base);await showing(p,'Juanita');
  await p.getByRole('button',{name:'Reproducir demostración'}).click();await p.getByRole('button',{name:'Detener demostración'}).waitFor();
  await p.getByRole('button',{name:'Alegría',pressed:true}).waitFor({timeout:8000});
  await p.keyboard.press('Escape');await p.getByRole('button',{name:'Reproducir demostración'}).waitFor();
  await p.waitForTimeout(2000);assert.equal(await p.getByRole('button',{name:'Alegría',pressed:true}).count(),1,'the tour stays where it was stopped');
  await p.getByRole('button',{name:'Reproducir demostración'}).click();await p.locator('#smile').fill('55');await p.getByRole('button',{name:'Reproducir demostración'}).waitFor();
  assert.deepEqual(errors,[]);await c.close();console.log('PASS tour: starts on request, stops with Escape and with any manual control');
 }

 // The tour waves and cheers too, and leaving it puts the arms back where the person had them.
 {
  const {context:c,page:p,errors}=await open(chrome,{viewport:{width:1280,height:800}});
  await p.goto(base);await showing(p,'Juanita');
  const stage=p.locator('.three-stage'),tour=name=>p.getByRole('button',{name});
  await tour('Reproducir demostración').click();
  await p.waitForFunction(()=>document.querySelector('.three-stage')?.getAttribute('data-gesture')==='wave',null,{timeout:12000});
  await p.keyboard.press('Escape');await tour('Reproducir demostración').waitFor();
  assert.equal(await stage.getAttribute('data-gesture'),'rest','Escape puts the arms back at rest');
  await p.getByRole('button',{name:'Celebrar',exact:true}).click();
  await tour('Reproducir demostración').click();await tour('Detener demostración').waitFor();
  await p.waitForTimeout(300);await p.keyboard.press('Escape');await tour('Reproducir demostración').waitFor();
  assert.equal(await stage.getAttribute('data-gesture'),'cheer','and back to what the person had chosen');
  assert.deepEqual(errors,[]);await c.close();console.log('PASS tour arms: wave and cheer in the tour, restored when it stops');
 }

 // Idle breathing moves the character; people who prefer reduced motion get a still image.
 {
  for(const [motion,moves] of [['no-preference',true],['reduce',false]]){
   const {context:c,page:p}=await open(chrome,{viewport:{width:1280,height:800},reducedMotion:motion});
   await p.goto(base);await showing(p,'Juanita');await p.waitForTimeout(1200);
   const canvas=p.locator('.three-stage canvas'),a=await canvas.screenshot();await p.waitForTimeout(1500);const b=await canvas.screenshot();
   assert.equal(!a.equals(b),moves,`${motion}: idle motion ${moves?'present':'absent'}`);
   await c.close();
  }
  console.log('PASS idle motion: breathing without a preference, still with reduced motion');
 }

 // Manual arm gestures give people without a camera the whole range, on every character.
 {
  const {context:c,page:p,errors,requests}=await open(chrome,{viewport:{width:1440,height:900}});
  await p.goto(base);await showing(p,'Juanita');
  const stage=p.locator('.three-stage'),canvas=p.locator('.three-stage canvas'),press=name=>p.getByRole('button',{name,exact:true}).click();
  assert.equal(await stage.getAttribute('data-gesture'),'rest');assert.equal(await stage.getAttribute('data-arms'),'none');
  assert.equal(await p.getByRole('button',{name:'Reposo',pressed:true}).count(),1,'rest is the default');
  for(const [,name] of roster){
   await p.getByRole('radio',{name}).check();await showing(p,name);
   await press('Reposo');await p.waitForTimeout(300);const rest=await canvas.screenshot();
   await press('Saludo');await p.waitForTimeout(300);
   assert.equal(await stage.getAttribute('data-gesture'),'wave');assert.equal(await stage.getAttribute('data-arms'),'gesture');
   const wave=await canvas.screenshot();assert(!rest.equals(wave),`${name}: waving alters the render`);
   await press('Celebrar');await p.waitForTimeout(300);const cheer=await canvas.screenshot();
   assert(!cheer.equals(rest)&&!cheer.equals(wave),`${name}: cheering differs from rest and from waving`);
  }
  await press('Reposo');assert.equal(await stage.getAttribute('data-arms'),'none');
  // This context asks for reduced motion, so the wave holds still instead of sweeping.
  await press('Saludo');await p.waitForTimeout(400);const held=await canvas.screenshot();await p.waitForTimeout(900);
  assert((await canvas.screenshot()).equals(held),'reduced motion: the wave holds still');
  assert.deepEqual(errors,[]);assert.deepEqual(external(requests),[]);assert(!requests.some(r=>r.url.includes('/tracking/')),'gestures need no tracking model');
  await c.close();console.log('PASS arm gestures: wave and cheer on all six characters, still under reduced motion');
 }

 // A missing model file preserves an interactive procedural 3D scene.
 {
  const {context:c,page:p}=await open(chrome,{viewport:{width:390,height:900}});
  await c.route('**/assets/models/*.vrm',r=>r.abort());await p.goto(base);
  await p.locator('.plate[data-state="fallback3d"]').waitFor({timeout:25000});assert(await p.locator('.three-stage canvas').count());
  await p.locator('#smile').fill('80');assert.equal(await p.locator('#smile').inputValue(),'80');
  await p.getByRole('radio',{name:'Kiba'}).check();await p.locator('.plate[data-state="fallback3d"]').waitFor();assert.equal(await p.locator('.plate-name').textContent(),'Kiba');
  for(const name of ['Reposo','Saludo','Celebrar'])assert.equal(await p.getByRole('button',{name,exact:true}).isDisabled(),true,`${name}: gestures need the real model`);
  await c.close();console.log('PASS missing VRM: procedural 3D fallback, picker still works');
 }

 // A lost WebGL context presents the accessible 2D controls instead.
 {
  const {context:c,page:p}=await open(chrome,{viewport:{width:390,height:900},acceptDownloads:true});
  await p.goto(base);await showing(p,'Juanita');
  await p.locator('.three-stage canvas').evaluate(el=>el.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  await p.locator('#avatar-fallback').waitFor();await p.locator('.plate[data-state="fallback2d"]').waitFor();
  const eye=p.locator('#avatar-fallback ellipse').nth(1),before=await eye.getAttribute('ry');await p.locator('#blink').fill('100');assert.notEqual(await eye.getAttribute('ry'),before);
  const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Descargar retrato · PNG'}).click()]);assert.equal((await readFile(await download.path())).toString('hex',0,8),PNG);
  await c.close();console.log('PASS WebGL loss: interactive 2D fallback and PNG');
 }

 // The genuine local tracking model receives a fake browser camera only after a deliberate click.
 {
  const c=await chrome.newContext({viewport:{width:390,height:900},permissions:['camera'],reducedMotion:'reduce'}),p=await c.newPage(),requests=[];
  await c.addInitScript(()=>{const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.__cameraCalls=0;window.__frames=0;navigator.mediaDevices.getUserMedia=async options=>{window.__cameraCalls++;const stream=await original(options);window.__track=stream.getVideoTracks()[0];return stream};const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(value,...args){if(value?.type==='frame')window.__frames++;return send.call(this,value,...args)}});
  c.on('request',r=>requests.push({url:r.url(),method:r.method()}));await p.goto(base);assert.equal(await p.evaluate(()=>window.__cameraCalls),0);
  await p.getByRole('button',{name:'Iniciar cámara'}).click();await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('No se detectó un rostro'),null,{timeout:60000});
  assert.equal(await p.evaluate(()=>window.__cameraCalls),1);assert((await p.evaluate(()=>window.__frames))>0);assert.equal(await p.locator('#camera-preview').isVisible(),false);
  await p.getByLabel('Mostrar vista previa de cámara').check();assert.equal(await p.locator('#camera-preview').isVisible(),true);
  await p.getByRole('button',{name:'Detener cámara'}).click();assert.equal(await p.evaluate(()=>window.__track.readyState),'ended');assert.equal(await p.locator('#camera-preview').evaluate(el=>el.srcObject),null);
  assert.deepEqual(external(requests),[]);await c.close();console.log('PASS real local model with fake camera: explicit start, no face and track release');
 }

 // Mocked landmarks test calibration, loss of face and background cleanup deterministically.
 {
  const c=await chrome.newContext({permissions:['camera'],reducedMotion:'reduce'}),p=await c.newPage();
  await c.addInitScript(()=>{const Native=window.Worker;window.Worker=class extends Native{constructor(...args){super(...args);window.__trackingWorker=this}}});
  await c.route('**/tracking-worker.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockWorker}));
  await p.goto(base);await p.getByRole('button',{name:'Iniciar cámara'}).click();await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('Rostro detectado'),null,{timeout:20000});
  await p.getByRole('button',{name:'Calibrar posición neutral'}).click();await p.waitForFunction(()=>Number(document.querySelector('#smile').value)===0);
  await p.evaluate(()=>window.__trackingWorker.postMessage({type:'test-set',visible:true,values:{smile:80,blink:70,turn:16,tilt:0}}));await p.waitForFunction(()=>Number(document.querySelector('#smile').value)>40);
  // The tracker writes mouth, eyes and orientation only: emotion shapes and intensity stay where the person left them.
  assert.equal(await p.getByRole('button',{name:'Alegría',pressed:true}).count(),0);assert.equal(await p.locator('#strength').inputValue(),'100');
  await p.evaluate(()=>window.__trackingWorker.postMessage({type:'test-set',visible:false}));await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('No se detectó un rostro'));
  await p.evaluate(()=>{window.__track=document.querySelector('#camera-preview').srcObject.getVideoTracks()[0];Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
  await p.waitForFunction(()=>window.__track.readyState==='ended');await c.close();console.log('PASS synthetic tracking: calibration, no-face and background cleanup');
 }

 // Arm tracking against a stand-in worker: the option, the hand-over between camera and gesture, errors and release.
 {
  const {context:c,page:p,errors,requests}=await open(chrome,{viewport:{width:1440,height:900},permissions:['camera']});
  await c.addInitScript(()=>{const Native=window.Worker;window.Worker=class extends Native{constructor(...args){super(...args);window.__trackingWorker=this;window.__sent=[];const send=Native.prototype.postMessage;this.postMessage=(value,...rest)=>{if(value&&value.type!=='frame'&&value.type!=='test-set')window.__sent.push(JSON.parse(JSON.stringify(value)));return send.call(this,value,...rest)}}}});
  await c.route('**/tracking-worker.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockArmWorker}));
  await p.goto(base);await showing(p,'Juanita');
  const stage=p.locator('.three-stage'),canvas=p.locator('.three-stage canvas'),note=p.locator('#arms-status'),follow=p.locator('#follow-arms');
  const send=message=>p.evaluate(m=>window.__trackingWorker.postMessage(m),message),noteHas=text=>p.waitForFunction(t=>document.querySelector('#arms-status').textContent.includes(t),text,{timeout:8000});
  assert.equal(await follow.isChecked(),true,'following the arms is on by default');
  assert.match(await note.textContent(),/6 MB/,'the cost is stated before anything loads');
  assert(!requests.some(r=>r.url.includes('/tracking/')),'nothing is fetched until the camera starts');
  const rest=await canvas.screenshot();
  await p.getByRole('button',{name:'Iniciar cámara'}).click();
  await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('Rostro detectado'),null,{timeout:20000});
  assert.equal(await p.evaluate(()=>window.__sent.find(m=>m.type==='init').arms),true,'the worker is told that arms are wanted');
  await noteHas('No veo tus brazos');assert.equal(await stage.getAttribute('data-arms'),'none');
  await send({type:'test-set',pose:'raised'});await noteHas('Brazos detectados');
  assert.equal(await stage.getAttribute('data-arms'),'camera');assert.match(await stage.getAttribute('aria-label'),/rostro y tus brazos/);
  await p.waitForTimeout(300);assert(!rest.equals(await canvas.screenshot()),'raised arms alter the render');
  // What the camera sees wins over a manual gesture; the gesture takes over again when the arms leave the picture.
  await p.getByRole('button',{name:'Celebrar',exact:true}).click();assert.equal(await stage.getAttribute('data-arms'),'camera');
  await send({type:'test-set',pose:null});await noteHas('No veo tus brazos');
  assert.equal(await stage.getAttribute('data-arms'),'gesture','without arms in view the manual gesture takes over');
  await p.getByRole('button',{name:'Reposo',exact:true}).click();
  // Switching the option off while the camera runs tells the worker and leaves the face going.
  await send({type:'test-set',pose:'hanging'});await noteHas('Brazos detectados');
  await follow.uncheck();await p.waitForFunction(()=>window.__sent.some(m=>m.type==='arms'&&m.on===false));
  assert.match(await note.textContent(),/Solo la cara/);assert.equal(await stage.getAttribute('data-arms'),'none','arms stop driving the character as soon as the option is off');
  assert((await p.locator('#camera-status').textContent()).includes('Rostro detectado'),'the face keeps working');
  await follow.check();await p.waitForFunction(()=>window.__sent.some(m=>m.type==='arms'&&m.on===true));await noteHas('Brazos detectados');
  // A pose model that fails leaves the face working and the option explained, off and unavailable until the camera restarts.
  await send({type:'test-set',fail:true});await noteHas('No se pudo cargar');
  assert.equal(await follow.isDisabled(),true);assert.equal(await follow.isChecked(),false);assert.equal(await stage.getAttribute('data-arms'),'none');
  assert((await p.locator('#camera-status').textContent()).includes('Rostro detectado'),'the face survives a pose failure');
  await p.getByRole('button',{name:'Detener cámara'}).click();
  assert.equal(await stage.getAttribute('data-arms'),'none');assert.equal(await follow.isDisabled(),false,'stopping the camera gives the option back');
  assert.deepEqual(errors,[]);assert.deepEqual(external(requests),[]);await c.close();
  console.log('PASS arm tracking: default on, camera over gesture, switch off, failure and release');
 }

 // Where Worker is missing both models run in the page; the pose model still loads from this site and nothing leaves the device.
 {
  const {context:c,page:p,errors,requests}=await open(chrome,{viewport:{width:1280,height:800},permissions:['camera']});
  await c.addInitScript(()=>{window.Worker=undefined});
  await p.goto(base);await showing(p,'Juanita');
  await p.getByRole('button',{name:'Iniciar cámara'}).click();
  await p.waitForFunction(()=>document.querySelector('#arms-status').textContent.includes('No veo tus brazos'),null,{timeout:90000});
  assert((await p.locator('#camera-status').textContent()).includes('No se detectó un rostro'),'the face model runs in the page too');
  assert(requests.some(r=>r.url.endsWith('/pose_landmarker_lite.task')),'the pose model was requested from this site');
  await p.getByRole('button',{name:'Detener cámara'}).click();
  assert.deepEqual(errors,[]);assert.deepEqual(external(requests),[]);await c.close();
  console.log('PASS no-Worker fallback: face and pose models run in the page, nothing leaves the device');
 }

 // Denial, cancellation during load, and locale changes leave the camera off.
 {
  const c=await chrome.newContext({reducedMotion:'reduce'}),p=await c.newPage();
  await c.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}});
  await c.route('**/tracking-worker.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockWorker}));
  await p.goto(base);await p.getByRole('button',{name:'Iniciar cámara'}).click();await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('Se denegó el permiso'));
  assert(await p.getByRole('button',{name:'Iniciar cámara'}).isEnabled());assert(await p.locator('#smile').isEnabled());await c.close();console.log('PASS denied permission: manual controls stay available');
 }
 {
  const c=await chrome.newContext({reducedMotion:'reduce'}),p=await c.newPage();
  await c.addInitScript(()=>{window.__cameraCalls=0;navigator.mediaDevices.getUserMedia=()=>{window.__cameraCalls++;throw Error('unexpected')};const terminate=Worker.prototype.terminate;Worker.prototype.terminate=function(){window.__terminated=true;return terminate.call(this)}});
  // The worker is held back for six seconds: the click on Stop needs real frames to settle, and on a busy machine that alone can take seconds.
  let report,served;const requested=new Promise(resolve=>{report=resolve}),delivered=new Promise(resolve=>{served=resolve});
  await c.route('**/tracking-worker.js',async r=>{report();await new Promise(resolve=>setTimeout(resolve,6000));try{await r.fulfill({status:200,contentType:'text/javascript',body:mockWorker})}catch{}served()});
  await p.goto(base);await p.getByRole('button',{name:'Iniciar cámara'}).click();await Promise.race([requested,new Promise((_,reject)=>setTimeout(()=>reject(Error('worker load timeout')),5000))]);
  await p.getByRole('button',{name:'Detener cámara'}).click();await delivered;await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>window.__cameraCalls),0);assert.equal(await p.evaluate(()=>window.__terminated),true);
  await c.close();console.log('PASS cancelled model load: worker terminated, no camera');
 }
 {
  const c=await chrome.newContext({permissions:['camera'],reducedMotion:'reduce'}),p=await c.newPage();
  await c.route('**/tracking-worker.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockWorker}));
  await p.goto(base);await p.getByRole('button',{name:'Iniciar cámara'}).click();await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('Rostro detectado'));
  await p.evaluate(()=>window.__track=document.querySelector('#camera-preview').srcObject.getVideoTracks()[0]);
  await p.getByRole('button',{name:'EN: Read in English'}).click();assert.equal(await p.evaluate(()=>window.__track.readyState),'ended');assert(await p.getByRole('button',{name:'Start camera'}).isEnabled());
  await c.close();console.log('PASS language change releases camera');
 }
 // Picking another character leaves a running camera alone.
 {
  const c=await chrome.newContext({permissions:['camera'],reducedMotion:'reduce'}),p=await c.newPage();
  await c.route('**/tracking-worker.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockWorker}));
  await p.goto(base);await showing(p,'Juanita');await p.getByRole('button',{name:'Iniciar cámara'}).click();await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('Rostro detectado'));
  await p.evaluate(()=>window.__track=document.querySelector('#camera-preview').srcObject.getVideoTracks()[0]);
  await p.getByRole('radio',{name:'Vladi'}).check();await showing(p,'Vladi');assert.equal(await p.evaluate(()=>window.__track.readyState),'live');
  await p.getByRole('button',{name:'Detener cámara'}).click();assert.equal(await p.evaluate(()=>window.__track.readyState),'ended');
  await c.close();console.log('PASS character change: camera keeps running until stopped');
 }
 // A delayed permission must not leave a live stream after the user stops.
 {
  const c=await chrome.newContext({reducedMotion:'reduce'}),p=await c.newPage();
  await c.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{window.__resolveCamera=()=>{const canvas=document.createElement('canvas');const stream=canvas.captureStream(1);window.__lateTrack=stream.getVideoTracks()[0];resolve(stream)}})});
  await c.route('**/tracking-worker.js',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockWorker}));
  await p.goto(base);await p.getByRole('button',{name:'Iniciar cámara'}).click();await p.waitForFunction(()=>typeof window.__resolveCamera==='function');
  await p.getByRole('button',{name:'Detener cámara'}).click();await p.evaluate(()=>window.__resolveCamera());await p.waitForFunction(()=>window.__lateTrack.readyState==='ended');
  await c.close();console.log('PASS delayed camera permission: track released after stop');
 }
} finally {await chrome.close()}

for(const [name,engine,opts] of [['Firefox',firefox,{}],['WebKit',webkit,process.env.WEBKIT_EXECUTABLE_PATH?{executablePath:process.env.WEBKIT_EXECUTABLE_PATH,env}:{}]]){
 const browser=await engine.launch(opts);
 try{
  const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await c.newPage();
  await p.goto(base);
  // A headless engine on a machine without a GPU (a CI runner) can have no WebGL at all. With WebGL the page must reach the 3D model; without it, its documented 2D fallback. Either way this block checks the manual controls.
  await p.locator('.plate:not([data-state="loading"])').waitFor({timeout:40000});
  const webgl=await p.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')||document.createElement('canvas').getContext('webgl')));
  const render=webgl?'model':'fallback2d';
  assert.equal(await p.locator('.plate').getAttribute('data-state'),render,`${name}: WebGL is ${webgl?'':'not '}available, so the plate must be "${render}"`);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.locator('#smile').fill('80');assert.equal(await p.locator('#smile').inputValue(),'80');
  await p.getByRole('radio',{name:'Kiba'}).check();
  await p.locator('.plate-name').filter({hasText:'Kiba'}).waitFor({timeout:30000});await p.locator(`.plate[data-state="${render}"]`).waitFor({timeout:30000});
  await p.getByRole('button',{name:'EN: Read in English'}).click();assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');await p.getByRole('button',{name:'Start camera'}).waitFor();
  await c.close();console.log(`PASS ${name}: responsive manual controls, character picker and English (${webgl?'3D model':'2D fallback, no WebGL in this engine'})`);
 }finally{await browser.close()}
}
