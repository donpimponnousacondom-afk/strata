'use strict';
const canvas=$('canvas'),workspace=$('workspace'), ctx=canvas.getContext('2d'), side=document.querySelector('aside');
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const newCanvas=(w=W,h=H)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const copy=image=>{const c=newCanvas(image.width,image.height);c.getContext('2d').drawImage(image,0,0);return c};
const uid=()=>Math.random().toString(36).slice(2);
const active=()=>layers.find(l=>l.id===current);
const someVisible=()=>layers.some(l=>!l.hidden&&l.alpha>0&&(l.base||l.strokes.length));
let W=1448,H=1086,layers=[],current,seq=0,title='Sky Courier',past=[],future=[],zoom=1,panX=0,panY=0,view3D=false,playing=false,progress=1,exporting=false;
let artChanged=false, tool='brush', color='#10b5a7',secondary='#ffffff', prevTool='brush';
let orbit=false, yaw=-.32,tt,stroke=null,drag=null,staging,canvasFrame,dragLayer=null;
const popup=$('popup'),modal=$('modal');
document.addEventListener('click',e=>{if(!layers.length){e.preventDefault();e.stopPropagation();notify('Preparing paint layers…',850)}},true);
function notify(message,ms=2300){clearTimeout(tt);$('toast').hidden=false;$('toast').textContent=message;tt=setTimeout(()=>$('toast').hidden=true,ms)}
const closePopup=()=>{popup.hidden=true;popup.innerHTML='';popup.anchor=null};
function popAt(anchor,build){
 if(anchor===popup.anchor)return closePopup();closePopup();popup.anchor=anchor;
 build(popup);popup.hidden=false;const a=anchor.getBoundingClientRect(),b=popup.getBoundingClientRect();
 popup.style.left=clamp(a.right-b.width,6,innerWidth-b.width-6)+'px';
 popup.style.top=(a.bottom+b.height+12<innerHeight?a.bottom+6:Math.max(4,a.top-b.height-6))+'px'
}
function menu(anchor,items){popAt(anchor,p=>items.forEach(item=>{
 if(!item){p.append(document.createElement('hr'));return}
 const [name,ic,click]=item,b=document.createElement('button');b.innerHTML=(ic?icon(ic):'');b.append(name);b.onclick=()=>{closePopup();click()};p.append(b)
}))}
document.addEventListener('pointerdown',e=>{if(!popup.hidden&&!popup.contains(e.target)&&!popup.anchor?.contains(e.target))closePopup()},{capture:true});
function showModal(name,content,submit,button='Apply'){
 closePopup();pause();$('modalTitle').textContent=name;$('closeModal').hidden=false;
 $('body').innerHTML=submit?'<form id="form">'+content+'<div class="actions"><button type="button" class="outlined" id="cancel">Cancel</button><button type="submit" class="primary">'+button+'</button></div></form>':content;
 if(submit){$('cancel').onclick=()=>modal.close();$('form').onsubmit=e=>{e.preventDefault();if(submit()!==false)modal.close()}}
 if(!modal.open)modal.showModal()
}
$('closeModal').onclick=()=>modal.close();
modal.oncancel=e=>{if(exporting)e.preventDefault()};
modal.onclick=e=>{if(e.target===modal&&!exporting){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}};
function rename(label,value,cb){
 showModal(label,'<input type="text" id="text" maxlength="60" required aria-label="Name">',()=>{let s=$('text').value.trim();if(!s)return false;cb(s)},'Rename');
 $('text').value=value;$('text').select()
}
function slider(el){el.style.setProperty('--v',(el.value-el.min)/(el.max-el.min)*100+'%');if(el.nextElementSibling?.tagName==='OUTPUT')el.nextElementSibling.textContent=el.value+(el.id==='size'?' px':'%')}
for(let r of document.querySelectorAll('input[type=range]:not(#scrub)')){r.addEventListener('input',()=>slider(r));slider(r)}
const tools={brush:['Studio pen','B'],pencil:['Pencil','P'],eraser:['Eraser','E'],fill:['Fill','G'],picker:['Eyedropper','I'],hand:['Pan','H'],zoom:['Zoom','Z']};
for(const [id,[name,key]] of Object.entries(tools)){
 if(id==='hand')$('tools').append(document.createElement('hr'));
 const b=document.createElement('button');b.id='tool-'+id;b.title=name+' ('+key+')';b.setAttribute('aria-label',name);b.innerHTML=icon(id);b.onclick=()=>choose(id);$('tools').append(b)
}
$('tools').append(document.createElement('hr'));
function choose(id){
 if(!layers.length)return;
 if(view3D)changeMode(false);toEdit();
 if(id==='picker'&&tool!=='picker')prevTool=tool;
 tool=id;for(let key in tools)$('tool-'+key).classList.toggle('on',key===tool);
 $('brushType').querySelector('span').textContent=tools[id][0];
 $('brushType').querySelector('svg').style.opacity=id==='pencil'?.45:1;
 $('size').disabled=!['brush','pencil','eraser'].includes(tool);
 $('opacity').disabled=!['brush','pencil','eraser','fill'].includes(tool);
 canvas.style.cursor={picker:'crosshair',fill:'crosshair',hand:'grab',zoom:'zoom-in'}[tool]||'none';$('cursor').hidden=true
}
$('brushType').onclick=()=>menu($('brushType'),Object.keys(tools).slice(0,5).map(k=>[tools[k][0],k,()=>choose(k)]));
let palette=['#19262e','#3e566a','#94a6b0','#faf7e9','#ffbf23','#ff784b','#ed4434','#9d2c37','#156368','#10b5a7','#72ddc2','#a3e4fa','#5b99ff','#947be6','#ed91be'];
function setColor(c){
 color=c.toLowerCase();$('frontColor').style.background=color;$('backColor').style.background=secondary;
 $('hex').style.setProperty('--color',color);$('hex').textContent=color.toUpperCase();
 $('swatches').innerHTML='';
 for(let v of palette){let b=document.createElement('button');b.title=v.toUpperCase();b.style.background=v;b.setAttribute('aria-label',v);b.classList.toggle('chosen',v===color);b.onclick=()=>{setColor(v);if(!['brush','pencil','fill'].includes(tool))choose('brush')};$('swatches').append(b)}
 const plus=document.createElement('button');plus.id='newSwatch';plus.innerHTML=icon('plus');plus.title='Add a color to the palette';plus.onclick=()=>editColor(true);$('swatches').append(plus)
}
function editColor(add=false,back=false){
 const el=$('colorInput');el.value=back?secondary:color;
 el.oninput=()=>{if(back){secondary=el.value;setColor(color)}else setColor(el.value)};
 el.onchange=()=>{if(add&&!palette.includes(color)){palette.splice(14,1,color);setColor(color);saveSoon()}};
 el.click()
}
$('colorPick').onclick=$('frontColor').onclick=()=>editColor();
$('hex').onclick=()=>{showModal('Brush color','<label class="field">Hex<input id="hexText" style="max-width:145px" pattern="#?[a-fA-F0-9]{6}" required></label>',()=>setColor('#'+$('hexText').value.replace('#','')));$('hexText').value=color;$('hexText').select()};
$('backColor').onclick=()=>editColor(false,true);
$('swap').onclick=()=>{let old=color;setColor(secondary);secondary=old;setColor(color)};
setColor(color);
function layer(name,base=null,bed=false){return {name,base,id:uid(),bed,strokes:[],mode:'source-over',alpha:1,locked:bed,hidden:false,canvas:base||newCanvas()}}
function reconstitute(l){
 if(!l.strokes.length){l.canvas=l.base||newCanvas();return}
 l.canvas=l.base?copy(l.base):newCanvas();const g=l.canvas.getContext('2d');
 for(const s of l.strokes)paintStroke(g,s)
}
function composite(g,list,get=(l)=>l.canvas,w=W,h=H){
 g.save();g.clearRect(0,0,w,h);
 for(const l of list){
  if(l.hidden||!l.alpha)continue;
  const src=get(l);if(!src)continue;
  g.globalAlpha=l.alpha;g.globalCompositeOperation=l.mode;g.drawImage(src,0,0,w,h)
 }g.restore()
}
function paint(){
 if(!layers.length)return;
 if(view3D)renderDepth();
 else if(progress!==1)preview(progress);
 else composite(ctx,layers)
}
function snapshot(){return {current,layers:layers.map(({canvas,...l})=>l)}}
function checkpoint(){past.push(snapshot());if(past.length>60)past.shift();future=[]}
function restore(from,to){
 if(!from.length)return;toEdit();to.push(snapshot());const state=from.pop();
 const old=new Map(layers.map(l=>[l.id,l]));layers=state.layers;current=state.current;
 layers.forEach(l=>{const o=old.get(l.id);if(o&&o.strokes===l.strokes&&o.base===l.base)l.canvas=o.canvas;else reconstitute(l)});updated()
}
$('undo').onclick=()=>restore(past,future);$('redo').onclick=()=>restore(future,past);
function change(fn){if(!layers.length)return;toEdit();checkpoint();fn();updated()}
function updated(){
 artChanged=true;$('undo').disabled=!past.length;$('redo').disabled=!future.length;
 invalidateReplay();rows();paint();saveSoon();queueStrip()
}
function selectLayer(l){
 toEdit();current=l.id;syncRows();if(view3D)paint()
}
function syncRows(){
 const a=active();if(!a)return;
 for(let r of $('layers').children)r.classList.toggle('selected',r.dataset.id===current);
 $('blend').value=a.mode;$('opText').textContent=Math.round(a.alpha*100)+'%';
 $('delete').disabled=a.locked||layers.length===1;
 $('count').textContent=layers.length
}
function rows(){
 const box=$('layers');let scroll=box.scrollTop;box.innerHTML='';
 for(const l of layers.slice().reverse()){
  const row=document.createElement('div');row.dataset.id=l.id;row.className='row'+(l.hidden?' muted':'');row.tabIndex=0;
  row.innerHTML='<button class="visibility" title="'+(l.hidden?'Show':'Hide')+' layer">'+icon(l.hidden?'hidden':'eye')+'</button><canvas class="thumb" width="104" height="78"></canvas><span class="name"></span><button class="lockBtn '+(l.locked?'locked':'')+'" title="'+(l.locked?'Unlock':'Lock')+' layer">'+icon(l.locked?'lock':'unlock')+'</button><button class="gripBtn" title="Drag to reorder · Click for options">'+icon('grip')+'</button>';
  const thumb=row.querySelector('canvas'),g=thumb.getContext('2d');if(W/H>4/3)thumb.height=Math.max(1,Math.round(104*H/W));else thumb.width=Math.max(1,Math.round(78*W/H));
  g.imageSmoothingQuality='high';g.drawImage(l.canvas,0,0,thumb.width,thumb.height);
  const name=row.querySelector('.name');name.textContent=l.name;name.title='Double-click to rename '+l.name;
  row.querySelector('.visibility').onclick=e=>{e.stopPropagation();change(()=>l.hidden=!l.hidden)};
  row.querySelector('.lockBtn').onclick=e=>{e.stopPropagation();change(()=>l.locked=!l.locked)};
  row.onclick=()=>selectLayer(l);
  row.ondblclick=()=>renameLayer(l);row.onkeydown=e=>{if(e.target===row&&e.key==='Enter')selectLayer(l)};
  const grip=row.querySelector('.gripBtn');
  row.oncontextmenu=e=>{e.preventDefault();layerMenu(l,grip)};
  grip.onpointerdown=e=>{if(e.button)return;e.preventDefault();e.stopPropagation();grip.setPointerCapture(e.pointerId);dragLayer={l,start:e.clientY}};
  grip.onpointermove=e=>{if(!dragLayer)return;const d=dragLayer;if(Math.abs(d.start-e.clientY)<4&&!d.moved)return;d.moved=true;
   const rect=box.getBoundingClientRect();if(e.clientY<rect.top+16)box.scrollTop-=10;if(e.clientY>rect.bottom-16)box.scrollTop+=10;
   box.querySelectorAll('.target').forEach(r=>r.classList.remove('target','below'));
   const r=document.elementFromPoint(rect.left+60,clamp(e.clientY,rect.top+9,rect.bottom-9))?.closest('.row');
   if(r){const pos=r.getBoundingClientRect();const below=e.clientY>pos.top+pos.height/2;
    r.classList.add('target');r.classList.toggle('below',below);d.before=layers.findIndex(o=>o.id===r.dataset.id)+(below?0:1)}
  };
  grip.onpointerup=e=>{if(!dragLayer)return;const d=dragLayer;dragLayer=null;
   if(d.moved){const i=layers.indexOf(l);if(d.before!==undefined)moveLayer(l,d.before-(d.before>i?1:0));else rows()}
   else layerMenu(l,grip)
  };
  grip.onpointercancel=()=>{dragLayer=null;rows()};
  grip.onkeydown=e=>{if(['Enter',' '].includes(e.key))layerMenu(l,grip)};
  box.append(row)
 }
 box.scrollTop=scroll;syncRows()
}
function renameLayer(l){rename('Rename layer',l.name,s=>change(()=>l.name=s))}
function moveLayer(l,to){change(()=>{layers.splice(layers.indexOf(l),1);layers.splice(to,0,l);current=l.id})}
function layerMenu(l,b){
 selectLayer(l);const i=layers.indexOf(l),items=[['Rename','pencil',()=>renameLayer(l)],[l.locked?'Unlock':'Lock',l.locked?'unlock':'lock',()=>change(()=>l.locked=!l.locked)],['Duplicate','duplicate',()=>$('duplicate').click()]];
 if(i<layers.length-1)items.push(['Move up','layers',()=>moveLayer(l,i+1)]);
 if(i>0)items.push(['Move down','layers',()=>moveLayer(l,i-1)]);
 if(!l.locked)items.push(null,['Clear layer','eraser',()=>change(()=>{l.strokes=[];l.base=null;l.bed=false;reconstitute(l)})]);
 menu(b,items)
}
function addLayer(l){
 if(layers.length>=32)return notify('This canvas supports up to 32 layers');
 change(()=>{layers.splice(layers.indexOf(active())+1,0,l);current=l.id});$('layers').querySelector('.selected').scrollIntoView({block:'nearest'})
}
$('add').onclick=()=>addLayer(layer('Layer '+(layers.length+1)));
$('duplicate').onclick=()=>{const a=active();if(a)addLayer({...layer(a.name+' copy',copy(a.canvas)),mode:a.mode,alpha:a.alpha})};
$('delete').onclick=()=>{const a=active();if(!a||a.locked||layers.length<=1)return;
 change(()=>{const i=layers.indexOf(a);layers.splice(i,1);current=layers[Math.min(i,layers.length-1)].id});notify('Layer removed. Use Undo to restore it.')};
$('blend').onchange=()=>change(()=>active().mode=$('blend').value);
$('layerOpacity').onclick=()=>{const a=active();if(!a)return;toEdit();popAt($('layerOpacity'),p=>{
 p.innerHTML='<label>Opacity <input id="la" aria-label="Layer opacity" type="range" min="0" max="100" value="'+Math.round(a.alpha*100)+'"><output></output></label>';
 const input=$('la');let started=false;slider(input);input.oninput=()=>{if(!started){checkpoint();started=true}slider(input);a.alpha=input.value/100;$('opText').textContent=input.value+'%';paint()};
 input.onchange=()=>{started=false;updated()}
})};
function showPane(open){side.classList.toggle('open',open);$('shade').hidden=!open}
$('paneToggle').onclick=()=>showPane(!side.classList.contains('open'));$('shade').onclick=$('closePane').onclick=()=>showPane(false);
function layout(){
 const w=workspace.clientWidth,h=workspace.clientHeight;
 const pad=w<630?12:30;const space=h<350?20:h<560?78:85;
 const factor=Math.min((w-pad*2)/W,Math.max(60,h-space)/H);zoom=Math.max(.005,factor*zoomRatio);
 panX=clamp(panX,-(W*zoom+w)/2+34,(W*zoom+w)/2-34);panY=clamp(panY,-(H*zoom+h)/2+34,(H*zoom+h)/2-34);
 Object.assign(canvas.style,{width:W*zoom+'px',height:H*zoom+'px',left:((w-W*zoom)/2+panX)+'px',top:((h-H*zoom)/2+panY-(h<350?0:6))+'px'});
 $('zoomNum').textContent=Math.round(zoom*100)+'%';
 if(view3D||!$('three').hidden)paint()
}
let zoomRatio=1;
function fit(){panX=panY=0;zoomRatio=1;yaw=-.32;layout()}
function scaleBy(amount,x=0,y=0){
 const before=zoomRatio;zoomRatio=clamp(before*amount,.12,15);
 panX=x+(panX-x)*zoomRatio/before;panY=y+(panY-y)*zoomRatio/before;layout()
}
$('less').onclick=()=>scaleBy(.8);$('more').onclick=()=>scaleBy(1.25);$('zoomNum').onclick=()=>scaleBy(1/zoom);$('fit').onclick=fit;
workspace.onwheel=e=>{e.preventDefault();if(view3D){$('spacing').value=+$('spacing').value-Math.sign(e.deltaY)*5;slider($('spacing'));renderDepth();return}
 const r=workspace.getBoundingClientRect();scaleBy(Math.exp(clamp(-e.deltaY*.0017,-.5,.5)),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2+6)
};
function point(e){
 const r=canvas.getBoundingClientRect();
 return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height,p:e.pointerType==='pen'&&e.pressure?e.pressure:1}
}
function drawStroke(){
 if(!stroke)return;const l=active(),g=l.canvas.getContext('2d');
 g.clearRect(0,0,W,H);g.drawImage(staging,0,0);paintStroke(g,stroke);composite(ctx,layers);canvasFrame=0
}
const viewport=$('viewport');
viewport.onpointerdown=e=>{
 if(!layers.length||stroke||drag||e.button>1||exporting)return;
 if(progress<1||playing){toEdit();return}
 const p=point(e),r=workspace.getBoundingClientRect(),l=active();
 if(tool==='hand'||e.button===1){e.preventDefault();drag={x:e.clientX-panX,y:e.clientY-panY,id:e.pointerId};viewport.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';return}
 if(tool==='zoom'){scaleBy(e.altKey?.8:1.25,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2+6);return}
 if(e.target!==canvas)return;
 if(tool==='picker'){
  const pixel=ctx.getImageData(clamp(p.x,0,W-1),clamp(p.y,0,H-1),1,1).data;
  setColor('#'+[...pixel.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join(''));choose(['brush','pencil','fill'].includes(prevTool)?prevTool:'brush');return
 }
 if(l.locked||l.hidden||!l.alpha)return notify(l.locked?'Unlock this layer or add a new one.':'Make this layer visible before painting.');
 viewport.setPointerCapture(e.pointerId);checkpoint();
 staging=l.canvas;l.canvas=newCanvas();
 stroke={tool,color,size:+$('size').value,opacity:$('opacity').value/100,points:[p],seq:++seq,pointer:e.pointerId};
 if(tool==='fill')endStroke(e);else drawStroke()
};
viewport.onpointermove=e=>{
 const cursor=$('cursor'),r=workspace.getBoundingClientRect();
 cursor.hidden=(e.target!==canvas&&!stroke)||!['brush','pencil','eraser'].includes(tool)||!!drag||e.pointerType==='touch'||playing||progress<1;
 if(!cursor.hidden){const d=Math.max(4,$('size').value*zoom);Object.assign(cursor.style,{width:d+'px',height:d+'px',left:e.clientX-r.left+'px',top:e.clientY-r.top+'px'})}
 if(drag&&drag.id===e.pointerId){panX=e.clientX-drag.x;panY=e.clientY-drag.y;layout();return}
 if(!stroke||e.pointerId!==stroke.pointer)return;
 const samples=e.getCoalescedEvents?.();for(const t of samples?.length?samples:[e])stroke.points.push(point(t));
 if(!canvasFrame)canvasFrame=requestAnimationFrame(drawStroke)
};
viewport.onpointerleave=()=>$('cursor').hidden=true;
function endStroke(e){
 if(drag?.id===e.pointerId){drag=null;choose(tool)}
 if(!stroke||stroke.pointer!==e.pointerId)return;cancelAnimationFrame(canvasFrame);
 const l=active();if(stroke.tool!=='fill'&&e.type==='pointerup'&&e.pointerType!=='pen')stroke.points.push(point(e));
 drawStroke();l.strokes=l.strokes.concat(stroke);stroke=null;staging=null;updated()
}
viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=endStroke;
window.onkeydown=e=>{
 if(modal.open||exporting||stroke||!layers.length||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 const k=e.key.toLowerCase(),ctrl=e.metaKey||e.ctrlKey;
 if(ctrl){if(k==='z'||k==='y'){e.preventDefault();$(e.shiftKey||k==='y'?'redo':'undo').click()}
 if(k==='s'){e.preventDefault();saveProject()}return}
 if(k==='escape'){closePopup();showPane(false);if(view3D)changeMode(false);else toEdit();return}
 if(k===' '){e.preventDefault();if(!e.repeat)$('play').click();return}
 const id=Object.keys(tools).find(t=>tools[t][1].toLowerCase()===k);
 if(id)choose(id);if(k==='x')$('swap').click();if(k==='f')fit();
 if(k==='['||k===']'){$('size').value=+$('size').value+(k===']'?3:-3);slider($('size'))}
 if(k==='2'||k==='3')changeMode(k==='3');
 if(k==='?'||k==='/')$('keys').click()
};
