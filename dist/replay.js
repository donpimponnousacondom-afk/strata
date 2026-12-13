'use strict';
let duration=20,rate=1,loop=false,outro=true,anim,orbitAnim,clockStart,stripTimer,depthDrag,scene,flashing=null,spreadMode=false;
let tasks=[],passes=new Map(),eventTime=0,paintEnd=.75,playedStrokes=new Map(),lastRendered=0;
function invalidateReplay(){
 passes.clear();playedStrokes.clear();tasks=[];lastRendered=0;eventTime=0;
 const visible=layers.filter(l=>!l.hidden&&l.alpha>0);
 const parts=visible.filter(l=>!l.bed&&l.base);
 // Ink can sit above colors in the finished stack, but is drawn just after pencil.
 const ink=parts.find(l=>l.name==='Line art'),sk=parts.find(l=>l.name==='Rough sketch');
 if(ink&&sk){parts.splice(parts.indexOf(ink),1);parts.splice(parts.indexOf(sk)+1,0,ink)}
 const add=(l,s,weight)=>{tasks.push({l,s,start:eventTime,weight});eventTime+=weight};
 for(const l of parts)add(l,null,/sketch|line art/i.test(l.name)?1.5:/highlights/i.test(l.name)?.65:1);
 const strokes=visible.flatMap(l=>l.strokes.map(s=>({l,s}))).sort((a,b)=>a.s.seq-b.s.seq);
 for(const {l,s} of strokes)add(l,s,clamp(Math.sqrt(s.points.length)*.07,.2,1.3));
 paintEnd=outro&&visible.length>1?.74:.942;
}
const easing=v=>v<.5?4*v*v*v:1-Math.pow(-2*v+2,3)/2;
function movieAt(t){
 let spread=0,spin=-.32,selected=null;
 if(paintEnd<.9&&t>paintEnd){
  const u=(t-paintEnd)/(1-paintEnd);
  spread=easing(clamp(Math.min((u-.04)/.28,(.93-u)/.26),0,1));
  spin=-.44+u*.88;
  const stack=layers.filter(l=>!l.hidden);
  selected=stack[clamp(Math.floor((u-.23)*stack.length/.55),0,stack.length-1)]
 }
 if(spread>.0001)return {spread,spin,selected};
 if(!tasks.length||t>=paintEnd)return {selected:tasks.at(-1)?.l,get:l=>l.canvas};
 const time=t/paintEnd*eventTime,done=new Map();
 if(time<lastRendered)playedStrokes.clear();lastRendered=time;
 let cur;
 for(const task of tasks){
  if(task.start>time)break;
  const {l,s,start,weight}=task,f=clamp((time-start)/weight,0,1);cur=l;
  if(!s){
   if(f>=1)done.set(l,l.base);
   else{if(!passes.has(l))passes.set(l,makeReveal(l.base,l.name));done.set(l,passes.get(l)(f))}
  } else {
   let cache=playedStrokes.get(l);
   if(!cache){cache={seq:-1,c:l.base?copy(l.base):newCanvas()};playedStrokes.set(l,cache)}
   if(f>=1){
    if(cache.seq<s.seq){paintStroke(cache.c.getContext('2d'),s);cache.seq=s.seq}
    done.set(l,cache.c)
   }else{
    if(!cache.frame)cache.frame=newCanvas();
    const g=cache.frame.getContext('2d');g.clearRect(0,0,W,H);g.drawImage(cache.c,0,0);paintStroke(g,s,f);done.set(l,cache.frame)
   }
  }
 }
 return {get:l=>done.get(l)||(l.bed?l.base:null),selected:cur}
}
function setPlayingRow(l){
 if(flashing===l)return;flashing=l;
 const r=$('layers').querySelector('.activeStep');if(r)r.classList.remove('activeStep');
 $('layers').classList.toggle('stepping',!!l);
 if(l){const row=Array.from($('layers').children).find(r=>r.dataset.id===l.id);if(row){row.classList.add('activeStep');row.scrollIntoView({block:'nearest'})}}
}
// Orthographic projection of parallel planes. All textures come from the live layers.
function stackScene(g,w,h,amount,azimuth,tilt,spacing,focus,labels=false,connector=false){
 const list=layers.filter(l=>!l.hidden&&l.alpha>0),n=list.length;
 g.save();g.clearRect(0,0,w,h);
 if(!n){g.restore();return}
 const angle=azimuth*amount,elevation=tilt*amount*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),squash=Math.cos(elevation);
 const planeW=W*Math.abs(cos)+H*Math.abs(sin),planeH=(H*Math.abs(cos)+W*Math.abs(sin))*squash;
 const labelW=labels&&w>440?Math.min(w*.24,186):0;
 const baseline=Math.min(w/W,h/H);
 const span=h*.57*spacing/100*(n>1?1:0);
 const pitch=amount*span/Math.max(1,n-1);
 const z=Math.min((w*(1-amount*.14)-labelW*amount)/planeW,(h*(1-amount*.092)-pitch*(n-1))/planeH);
 const sc=baseline+(z-baseline)*amount;
 const x=(w-labelW*amount)/2;const links=[];
 for(let i=0;i<n;++i){
  const l=list[i],y=h/2+((n-1)/2-i)*pitch,sel=l===focus;
  g.save();g.translate(x,y);g.scale(sc,sc*squash);g.rotate(angle);g.translate(-W/2,-H/2);
  g.fillStyle=sel?'rgba(75,232,204,.14)':'rgba(126,161,188,.07)';g.globalAlpha=amount;g.fillRect(0,0,W,H);
  g.globalAlpha=l.alpha*(1-amount*(sel?0:.22));g.globalCompositeOperation=amount<.1?l.mode:'source-over';g.drawImage(l.canvas,0,0);
  g.globalAlpha=amount;g.globalCompositeOperation='source-over';g.strokeStyle=sel?'#65ffe3':'#91abc35e';g.lineWidth=(sel?2:1)/(sc*Math.sqrt(squash));g.strokeRect(0,0,W,H);
  g.restore();
  if(connector&&n<=14){
   let idx=layers.length-1-layers.indexOf(l),row=Math.min(82,730/layers.length);
   const ex=x+W*sc/2*cos+H*sc/2*Math.abs(sin);
   const ey=y+(W*sin-(sin>0?1:-1)*H*cos)*sc*squash*.5;
   links.push({ex,ey,y2:(147+(idx+.5)*row)*h/900,sel})
  }
  if(labelW){
   let edge=x+planeW*sc/2,ly=h/2+((n-1)/2-i)*Math.min(h*.84/Math.max(n-1,1),pitch*1.28);
   const ex=w-labelW+12;g.globalAlpha=amount;g.beginPath();g.moveTo(edge,y);g.lineTo(ex-20,ly);g.lineTo(ex-4,ly);
   g.strokeStyle=sel?'#64e6c6':'#8095a64d';g.lineWidth=1;g.stroke();
   g.fillStyle=sel?'#68f3d9':'#a8b8c5';g.font=(sel?'600 ':'')+clamp(pitch*.68,10,14)+'px Arial';g.textBaseline='middle';
   if(sel||pitch>12)g.fillText(l.name,ex+3,ly,labelW-24);
   g.globalAlpha=1;
  }
 }
 for(let {ex,ey,y2,sel} of links.sort((a,b)=>a.sel-b.sel)){
  g.globalAlpha=amount*(sel?1:.4);g.strokeStyle=sel?'#60f3d9':'#849eb2';g.fillStyle=g.strokeStyle;g.lineWidth=sel?2:1;
  g.beginPath();g.moveTo(ex,ey);g.lineTo(ex+(w-ex)*.24,ey);g.lineTo(w-w*.04,y2);g.lineTo(w,y2);g.stroke();
  g.beginPath();g.arc(ex,ey,sel?5:3,0,Math.PI*2);g.fill()
 }
 g.restore()
}
const space=$('three');
function renderDepth(frame){
 const scale=Math.min(2,window.devicePixelRatio||1),w=workspace.clientWidth,h=workspace.clientHeight;
 const tw=Math.round(w*scale),th=Math.round(h*scale);
 if(space.width!==tw||space.height!==th){space.width=tw;space.height=th}
 const g=space.getContext('2d');g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,w,h);
 if(frame){
  const a=frame.spread;const borderX=(1-a)*(w-W*zoom)/2,borderY=(1-a)*(h-H*zoom)/2;
  g.save();g.translate(borderX+panX*(1-a),borderY+(panY-(h<350?0:6))*(1-a));
  stackScene(g,w-2*borderX,h-2*borderY,a,frame.spin,64,96,frame.selected);g.restore()
 }else stackScene(g,w,h,1,yaw,+$('tilt').value,+$('spacing').value,active(),true)
}
function showDepth(show){space.hidden=!show;$('viewport').hidden=show;$('zoom').hidden=show;$('dimensions').hidden=show;if(show)$('cursor').hidden=true}
function changeMode(depth){
 if(!layers.length)return;
 if(playing||progress<1)toEdit();view3D=depth;
 $('flat').classList.toggle('on',!depth);$('depth').classList.toggle('on',depth);
 $('paintControls').hidden=depth;$('depthControls').hidden=!depth;
 if(orbit)toggleOrbit();
 showDepth(depth);paint()
}
$('flat').onclick=()=>changeMode(false);$('depth').onclick=()=>changeMode(true);
$('tilt').oninput=$('spacing').oninput=()=>renderDepth();
function toggleOrbit(){
 orbit=!orbit;$('turn').classList.toggle('on',orbit);cancelAnimationFrame(orbitAnim);
 let start=performance.now();
 function orbitTick(time){if(!orbit)return;yaw+=(time-start)*.0004;start=time;renderDepth();orbitAnim=requestAnimationFrame(orbitTick)}
 if(orbit)orbitAnim=requestAnimationFrame(orbitTick)
}
$('turn').onclick=toggleOrbit;
space.onpointerdown=e=>{
 if(!view3D){toEdit();return}if(orbit)toggleOrbit();
 space.setPointerCapture(e.pointerId);depthDrag={x:e.clientX,y:e.clientY,yaw,tilt:+$('tilt').value};space.style.cursor='grabbing'
};
space.onpointermove=e=>{if(!depthDrag)return;yaw=depthDrag.yaw+(e.clientX-depthDrag.x)*.009;$('tilt').value=depthDrag.tilt+(e.clientY-depthDrag.y)*.25;slider($('tilt'));renderDepth()};
space.onlostpointercapture=()=>{depthDrag=null;space.style.cursor='grab'};
function timeLabel(seconds){return [Math.floor(seconds/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':')}
function indicator(t){
 $('track').style.setProperty('--p',t*100+'%');$('scrub').value=t*10000;
 $('now').textContent=timeLabel(t*duration);$('length').textContent=timeLabel(duration);
 $('backEdit').hidden=t===1||playing;
 $('scrub').setAttribute('aria-valuetext',timeLabel(t*duration)+' of '+timeLabel(duration))
}
function preview(t){
 progress=clamp(t,0,1);const f=movieAt(progress);
 indicator(progress);setPlayingRow(progress===1?null:f.selected);
 showDepth(!!f.spread);
 if(f.spread)renderDepth(f);else composite(ctx,layers,f.get);
 canvas.style.cursor=progress===1?({hand:'grab',zoom:'zoom-in',picker:'crosshair',fill:'crosshair'}[tool]||'none'):'pointer';
 if(progress===1)$('layers').querySelector('.selected')?.scrollIntoView({block:'nearest'})
}
function pause(){
 cancelAnimationFrame(anim);playing=false;
 $('play').innerHTML=icon('play');$('play').title='Play timelapse (Space)';indicator(progress)
}
function toEdit(){if(playing||progress<1){pause();preview(1)}}
$('backEdit').onclick=toEdit;
function seek(t){if(view3D)changeMode(false);pause();preview(t)}
$('start').onclick=()=>seek(0);$('finish').onclick=()=>seek(1);
$('scrub').oninput=e=>seek(+e.target.value/10000);
function tick(now){
 if(!playing)return;
 let t=(now-clockStart)*rate/(duration*1000);
 if(t>=1){if(!loop){pause();preview(1);return}clockStart=now;t=0}
 preview(t);anim=requestAnimationFrame(tick)
}
$('play').onclick=()=>{
 if(playing){pause();return}
 if(!someVisible()||!tasks.length)return notify('Paint a stroke or import an image to play it back.');
 if(view3D)changeMode(false);if(progress>=1)progress=0;
 playing=true;$('play').innerHTML=icon('pause');$('play').title='Pause (Space)';
 clockStart=performance.now()-progress*duration*1000/rate;anim=requestAnimationFrame(tick)
};
$('loop').onclick=()=>{loop=!loop;$('loop').classList.toggle('on',loop);$('loop').setAttribute('aria-pressed',loop)};
$('speed').onclick=()=>menu($('speed'),[.25,.5,1,1.5,2,4].map(v=>[v+'×',rate===v?'check':null,()=>{
 rate=v;$('speed').querySelector('span').textContent=v+'×';if(playing)clockStart=performance.now()-progress*duration*1000/rate
}]));
function dropdown(id,values,value){
 return '<span class="select"><select id="'+id+'">'+values.map(([k,n])=>'<option value="'+k+'" '+(String(k)===String(value)?'selected':'')+'>'+n+'</option>').join('')+'</select>'+icon('down')+'</span>'
}
function timeFields(){
 return '<label class="field">Duration'+dropdown('durationInput',[5,10,15,20,30,45,60].map(s=>[s,s+' seconds']),duration)+'</label><label class="field">3D layer reveal at the end<input type="checkbox" id="ending" '+(outro?'checked':'')+'></label>'
}
function readSettings(){
 duration=+$('durationInput').value;outro=$('ending').checked;invalidateReplay();indicator(progress);queueStrip();paint();saveSoon()
}
$('settings').onclick=()=>showModal('Timelapse settings',timeFields()+'<p>Playback speed affects the preview only. Exports use the duration above.</p>',readSettings);
function queueStrip(){clearTimeout(stripTimer);stripTimer=setTimeout(makeStrip,135)}
function makeStrip(){
 if(!layers.length)return;
 const strip=$('strip'),width=$('track').clientWidth,h=$('track').clientHeight;
 if(!width||!h)return;
 const n=clamp(Math.round(width/(h*1.38)),4,22);
 strip.width=width*2;strip.height=h*2;
 const g=strip.getContext('2d'),w=width/n;
 g.scale(2,2);
 const miniH=Math.max(2,Math.floor(Math.min(180,H/W*200))),miniW=Math.max(2,Math.floor(miniH*W/H));
 const mini=newCanvas(miniW,miniH),mg=mini.getContext('2d');
 const proxies=new Map();
 for(const l of layers){
  function miniCopy(src){if(!src)return null;const c=newCanvas(miniW,miniH);c.getContext('2d').drawImage(src,0,0,miniW,miniH);return c}
  proxies.set(l,{base:miniCopy(l.base),partial:l.strokes.length?miniCopy(l.base)||newCanvas(miniW,miniH):null})
 }
 const drawn=new Map(layers.map(l=>[l,l.bed?proxies.get(l).base:null]));let k=0;
 for(let i=0;i<n;i++){
  const t=(i+.55)/n,time=t*eventTime/paintEnd;
  while(k<tasks.length&&(tasks[k].start+tasks[k].weight*.46<=time||i===n-1)){
   const {l,s}=tasks[k++],pr=proxies.get(l);
   if(s){
    const small={...s,size:s.size*miniW/W,points:s.points.map(p=>({x:p.x*miniW/W,y:p.y*miniH/H,p:p.p}))};
    paintStroke(pr.partial.getContext('2d'),small);drawn.set(l,pr.partial)
   }else drawn.set(l,pr.base)
  }
  g.save();g.beginPath();g.rect(i*w,0,w-2,h);g.clip();
  const depth=paintEnd<.9&&t>.8&&t<.96;
  if(depth){g.fillStyle='#242933';g.fillRect(i*w,0,w,h);g.translate(i*w,0);stackScene(g,w-2,h,1,(t-.87)*4,60,95,active())}
  else{
   composite(mg,layers,l=>drawn.get(l),miniW,miniH);
   g.fillStyle='#f9f8f6';g.fillRect(i*w,0,w,h);
   const sc=Math.max(w/miniW,h/miniH);
   g.drawImage(mini,i*w+(w-miniW*sc)/2,(h-miniH*sc)/2,miniW*sc,miniH*sc)
  }
  g.fillStyle='#171c2636';g.fillRect(i*w,0,w,h);g.restore()
 }
}
new ResizeObserver(()=>{layout();queueStrip();if(innerWidth>925)showPane(false)}).observe(workspace);
