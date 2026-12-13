'use strict';
const baseCache=new WeakMap();
let pendingSave,saveEpoch=0,localDB=null,replaceWarning=false;
const db=new Promise(resolve=>{
 try{
  const req=indexedDB.open('strata-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('art');
  req.onsuccess=()=>{localDB=req.result;resolve(localDB)};
  req.onerror=req.onblocked=()=>resolve(null)
 }catch{resolve(null)}
});
function recent(){return new Promise(resolve=>{
 if(!localDB)return resolve(null);
 const req=localDB.transaction('art').objectStore('art').get('last');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null)
})}
function pack(){
 return {strata:1,width:W,height:H,title,current,palette,color,outro,duration,layers:layers.map(({canvas,base,...l})=>{
  if(base&&!baseCache.has(base))baseCache.set(base,base.toDataURL('image/png'));
  return {...l,base:base?baseCache.get(base):null}
 })}
}
function saveSoon(){
 const ver=++saveEpoch;clearTimeout(pendingSave);$('saved').title='Saving in this browser…';$('saved').style.opacity='.45';
 pendingSave=setTimeout(()=>{
  if(!layers.length)return;
  const fail=()=>{if(ver!==saveEpoch)return;$('saved').title='Could not autosave. Download your project.';$('saved').style.opacity='1';$('saved').style.color='#ffc86b';if(!replaceWarning){notify('Local saving unavailable. Download your project from the project menu.',5000);replaceWarning=true}};
  if(!localDB)return fail();
  try{
   const data=pack(),tx=localDB.transaction('art','readwrite');tx.objectStore('art').put(data,'last');
   tx.oncomplete=()=>{if(ver!==saveEpoch)return;$('saved').title='Saved in this browser';$('saved').style.opacity='1';$('saved').style.color=''};
   tx.onabort=tx.onerror=fail
  }catch{fail()}
 },650)
}
const safeTitle=()=>title.replace(/[^\p{L}\p{N} _.-]/gu,'').trim()||'Strata';
function download(blob,ext){
 if(!blob)return notify('Export failed. Try a smaller canvas.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=safeTitle()+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000)
}
function saveProject(){
 if(!layers.length)return;
 try{download(new Blob([JSON.stringify(pack())],{type:'application/json'}),'.strata');artChanged=false}
 catch{notify('Unable to save this project. Try exporting a PNG.')}
}
function begin(list,name,selected,isChange=true){
 pause();clearTimeout(pendingSave);progress=1;past=[];future=[];layers=list;title=name;current=selected||list.at(-1).id;
 seq=0;for(let l of list)for(let s of l.strokes)seq=Math.max(seq,s.seq);
 $('projectName').textContent=title;document.title=title+' — Strata';$('dimensions').textContent=W+' × '+H+' px';
 canvas.width=W;canvas.height=H;
 if(orbit)toggleOrbit();view3D=false;$('depth').classList.remove('on');$('flat').classList.add('on');
 $('depthControls').hidden=true;$('paintControls').hidden=false;
 showDepth(false);setPlayingRow(null);fit();choose('brush');$('layers').scrollTop=0;indicator(1);
 updated();artChanged=isChange;
 document.body.classList.remove('preparing');
 clearTimeout(stripTimer);makeStrip();
 $('layers').querySelector('.selected')?.scrollIntoView({block:'nearest'});
}
function validSize(w,h){return Number.isInteger(w)&&Number.isInteger(h)&&Math.min(w,h)>=1&&Math.max(w,h)<=4096&&w*h<=4400000}
async function loadProject(data){
 if(!data||data.strata!==1||!validSize(data.width,data.height)||!data.layers?.length||data.layers.length>32||!Array.isArray(data.layers))throw Error('Invalid project');
 const w=data.width,h=data.height,result=[],ids=new Set();
 const hex=v=>/^#[\da-f]{6}$/i.test(v);
 for(let record of data.layers){
  if(typeof record.name!=='string'||typeof record.id!=='string'||ids.has(record.id)||!Array.isArray(record.strokes)||!Number.isFinite(record.alpha))throw Error('Invalid layer');
  ids.add(record.id);
  let base=null;
  if(record.base){
   if(typeof record.base!=='string'||!record.base.startsWith('data:image/png;base64,'))throw Error('Invalid image');
   let im=new Image();im.src=record.base;await im.decode();if(im.naturalWidth!==w||im.naturalHeight!==h)throw Error('Size mismatch');
   base=newCanvas(w,h);base.getContext('2d').drawImage(im,0,0);baseCache.set(base,record.base)
  }
  for(const s of record.strokes){
   if(!['brush','eraser','pencil','fill'].includes(s.tool)||!hex(s.color)||!Number.isFinite(s.seq)||!Number.isFinite(s.opacity)||!(s.size>0&&s.size<=200)||!Array.isArray(s.points)||s.points.some(p=>![p.x,p.y,p.p].every(Number.isFinite)))throw Error('Invalid stroke')
  }
  const mode=Array.from($('blend').options).some(o=>o.value===record.mode)?record.mode:'source-over';
  result.push({name:record.name,id:record.id,strokes:record.strokes,base,mode,alpha:clamp(record.alpha,0,1),locked:!!record.locked,hidden:!!record.hidden,bed:!!record.bed})
 }
 W=w;H=h;for(let l of result)reconstitute(l);
 if(data.palette?.length===15&&Array.isArray(data.palette)&&data.palette.every(hex))palette=data.palette;
 setColor(hex(data.color)?data.color:color);
 duration=[5,10,15,20,30,45,60].includes(data.duration)?data.duration:20;outro=!!data.outro;
 begin(result,String(data.title||'Untitled'),ids.has(data.current)?data.current:null,true)
}
function artLayers(c,demo=false){return separateArt(c,demo).map(raw=>({...layer(raw.name,raw.canvas,raw.name==='Paper'),hidden:!!raw.hidden}))}
async function demo(){
 const im=new Image();im.src='skyline.png';await im.decode();const c=copy(im);
 const list=artLayers(c,true);W=c.width;H=c.height;duration=20;outro=true;begin(list,'Sky Courier',list.at(-1).id,false)
}
function fresh(w=1440,h=1080,name='Untitled'){
 W=w;H=h;let base=newCanvas();const g=base.getContext('2d');g.fillStyle='white';g.fillRect(0,0,W,H);begin([layer('Paper',base,true),layer('Layer 1')],name,null,false)
}
function confirmReplace(action){
 if(!artChanged)return action();
 showModal('Replace the current project?','<p>This browser keeps one current project. Download a copy first to keep its layers and brush strokes.</p><div class="actions"><button id="keep" class="outlined">Save a copy</button><button id="proceed" class="primary">Replace</button></div>');
 $('keep').onclick=saveProject;$('proceed').onclick=()=>{modal.close();action()}
}
function newProject(){
 showModal('New canvas','<input id="newName" type="text" placeholder="Untitled" aria-label="Project name" maxlength="60"><label class="field">Width in pixels<input id="width" type="number" value="1440" min="64" max="4096" required></label><label class="field">Height in pixels<input id="height" type="number" value="1080" min="64" max="4096" required></label><p id="resolution">Up to 4.4 megapixels. The paper layer can be hidden for transparency.</p>',()=>{
  const w=+$('width').value,h=+$('height').value,n=$('newName').value.trim()||'Untitled';
  if(!validSize(w,h)){$('resolution').textContent='Reduce the size to 4.4 megapixels or less.';$('resolution').style.color='#f5b961';return false}
  modal.close();confirmReplace(()=>fresh(w,h,n));return false
 },'Create')
}
$('project').onclick=()=>menu($('project'),[['New canvas','plus',newProject],['Rename project','pencil',()=>rename('Rename project',title,s=>{title=s;$('projectName').textContent=s;document.title=s+' — Strata';saveSoon()})],null,['Open project','folder',()=>$('openFile').click()],['Save project file','download',saveProject],null,['Load demo artwork','image',()=>confirmReplace(()=>demo().catch(()=>notify('Unable to load the demo.')))]]);
$('openFile').onchange=e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 confirmReplace(async()=>{try{await loadProject(JSON.parse(await file.text()))}catch{notify('Could not open this file. Select a saved .strata project.')}})
};
function choice(id,i,label,detail){return '<button type="button" class="withText choice outlined" id="'+id+'">'+icon(i)+'<span><strong>'+label+'</strong><small>'+detail+'</small></span></button>'}
async function importImage(file){
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type))return notify('Choose a PNG, JPEG, WebP or AVIF file.');
 let img;try{img=await createImageBitmap(file)}catch{return notify('Unable to open this image. Try a PNG or JPEG.')}
 const name=file.name.replace(/\.[^.]*$/,'').slice(0,60)||'Imported art';
 const factor=Math.min(1,2048/Math.max(img.width,img.height),Math.sqrt(2950000/(img.width*img.height)));
 const w=Math.max(1,Math.round(img.width*factor)),h=Math.max(1,Math.round(img.height*factor));
 showModal('Import image','<p id="incoming"></p>'+choice('autoSplit','layers','Create a layered timelapse','Start a new project with estimated sketch, color and detail layers.')+choice('single','image','Add to this canvas','Fit the image onto a new layer above the selection.')+choice('trace','pencil','Use as a tracing guide','Create a new canvas with a faint image beneath an empty layer.'));
 $('incoming').textContent=name+' · '+w+' × '+h+' px'+(factor<1?' after resizing':'');
 function raster(tw,th){
  const c=newCanvas(tw,th),g=c.getContext('2d'),f=Math.min(tw/img.width,th/img.height);
  g.imageSmoothingQuality='high';g.drawImage(img,(tw-img.width*f)/2,(th-img.height*f)/2,img.width*f,img.height*f);img.close();return c
 }
 $('single').onclick=()=>{modal.close();addLayer(layer(name,raster(W,H)))};
 $('trace').onclick=()=>{modal.close();confirmReplace(()=>{
  const c=raster(w,h);fresh(w,h,name);
  layers.splice(1,0,{...layer('Reference',c),locked:true,alpha:.33});updated()
 })};
 $('autoSplit').onclick=()=>{modal.close();confirmReplace(()=>{
  showModal('Creating layers','<p>Tracing edges and grouping colors on this device…</p>');$('closeModal').hidden=true;
  setTimeout(()=>{
   try{const c=raster(w,h),list=artLayers(c);W=w;H=h;begin(list,name);notify('Estimated '+list.length+' layers. Press Play to preview.',3500)}
   catch{notify('Unable to separate this image. Try a smaller file.')}
   finally{modal.close()}
  },50)
 })}
}
$('import').onclick=()=>$('file').click();$('file').onchange=e=>{importImage(e.target.files[0]);e.target.value=''};
window.addEventListener('dragover',e=>{e.preventDefault();if(!modal.open)$('drop').hidden=false});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;if(!modal.open)importImage(e.dataTransfer.files[0])});
window.addEventListener('paste',e=>{if(!modal.open&&e.clipboardData?.files.length)importImage(e.clipboardData.files[0])});
$('keys').onclick=()=>showModal('Keyboard shortcuts',[
 ['Studio pen / Pencil','B / P'],['Eraser / Fill','E / G'],['Eyedropper','I'],['Brush size','[   ]'],['Swap colors','X'],['Pan / Zoom / Fit','H / Z / F'],['Canvas / 3D View','2 / 3'],['Play or pause','Space'],['Back to painting','Esc'],['Undo','Ctrl / ⌘ Z'],['Redo','Ctrl / ⌘ Shift Z'],['Save project','Ctrl / ⌘ S']
].map(([n,k])=>'<div class="shortcut">'+n+'<kbd>'+k+'</kbd></div>').join(''));
$('help').onclick=()=>showModal('Painting in Strata','<p><strong>Start painting.</strong> Use the project menu beside the logo to create a blank canvas. Or import an image and choose how to use it.</p><p><strong>Work in layers.</strong> Select a row to paint on it. Use the eye to hide it, the handle to reorder it, or double-click its name to rename it. A locked layer must be unlocked before painting.</p><p><strong>Replay your work.</strong> Press Play or drag along the filmstrip. Imported artwork uses an estimated sequence. Your own strokes follow the order you made them on the current visible layers.</p><p><strong>Explore in 3D.</strong> Drag to rotate and tilt the stack. Adjust spacing or turn on Orbit.</p><p><strong>Keep a copy.</strong> One current project saves in this browser. Download a project file to keep an editable backup.</p>');
$('export').onclick=()=>menu($('export'),[['Timelapse video','film',videoDialog],['PNG image','image',()=>{
 const c=newCanvas();composite(c.getContext('2d'),layers);c.toBlob(blob=>download(blob,'.png'))
}],['Editable project','layers',saveProject]]);
(async function init(){
 try{await db;const data=await recent();if(data)await loadProject(data);else await demo()}
 catch{try{await demo()}catch{fresh();notify('Started with a new canvas.')}} 
})();
