'use strict';
// Export renders directly from the project, independent of the current UI scale.
function movieRenderer(limit,withPanel){
 const panelRatio=withPanel?.367:0;
 const ratio=clamp(W/H,.55,2.1);
 const unit=Math.min(limit/(ratio+panelRatio),1080);
 const h=Math.round(unit/2)*2,w=Math.round(unit*ratio/2)*2,p=Math.round(unit*panelRatio/2)*2;
 const out=newCanvas(w+p,h),g=out.getContext('2d',{alpha:false}),art=newCanvas(w,h),a=art.getContext('2d'),v=Math.min(w/W,h/H);
 const list=layers.slice().reverse();
 const thumbs=list.map(l=>{
  let t=newCanvas(96,72),q=t.getContext('2d');const s=Math.min(96/W,72/H);
  for(let y=0;y<72;y+=9)for(let x=0;x<96;x+=9){q.fillStyle=(x/9+y/9)%2?'#4a4e57':'#555a64';q.fillRect(x,y,9,9)}
  q.imageSmoothingQuality='high';q.drawImage(l.canvas,(96-W*s)/2,(72-H*s)/2,W*s,H*s);return t
 });
 function panel(frame,t){
  const u=h/900;g.save();g.translate(w,0);g.scale(u,u);
  const width=p/u;
  g.fillStyle='#1f2229';g.fillRect(0,0,width,900);
  function text(str,x,y,size,color='#dfe3ea',bold=false,max=width){
   g.font=(bold?'600 ':'')+size+'px Arial, "DejaVu Sans", sans-serif';g.textBaseline='middle';g.fillStyle=color;g.fillText(str,x,y,max)
  }
  function line(pts,color='#3a3e48',b=1.5){
   g.beginPath();for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.strokeStyle=color;g.lineWidth=b;g.lineJoin=g.lineCap='round';g.stroke()
  }
  const mint='#70e6cc';
  line([19,30,33,23,47,30,33,37,19,30],mint,2);line([19,36,33,43,47,36],mint,2);line([19,42,33,49,47,42],mint,2);
  text('Layers',60,36,22,'#fff',true);
  if(frame.spread)text('3D VIEW',width-93,36,15,mint,true);
  else for(let j=0;j<3;j++)line([width-42,30+j*6,width-21,30+j*6],'#bfc4ce',2);
  line([0,68,width,68]);
  g.fillStyle='#2d313a';g.fillRect(18,84,144,36);g.fillRect(172,84,width-190,36);
  const selected=frame.selected||list.at(-1),mode=selected?.mode==='source-over'?'Normal':selected?.mode||'Normal';
  text(mode,29,102,16,'#e1e4ec',false,109);line([140,100,145,105,150,100],'#aab4bf',2);
  text('Opacity',182,102,15,'#bcc2cc');text(Math.round((selected?.alpha??1)*100)+'%',width-77,102,16);
  line([0,137,width,137]);
  const maxRows=Math.min(list.length,14),row=Math.min(82,730/maxRows);
  const first=clamp(list.indexOf(selected)-7,0,Math.max(0,list.length-maxRows));
  for(let i=first;i<first+maxRows;i++){
   const l=list[i],focus=selected===l,cy=147+(i-first+.5)*row;
   if(focus){g.fillStyle='#244441';g.fillRect(0,cy-row/2,width,row);g.fillStyle=mint;g.fillRect(0,cy-row/2,4,row)}
   g.globalAlpha=l.hidden?.42:1;
   const shade=focus?mint:'#b4becb';
   g.strokeStyle=shade;g.lineWidth=2;g.beginPath();g.moveTo(18,cy);g.quadraticCurveTo(29,cy-15,40,cy);g.quadraticCurveTo(29,cy+15,18,cy);g.stroke();
   g.beginPath();g.arc(29,cy,3.8,0,2*Math.PI);g.fillStyle=shade;g.fill();if(l.hidden)line([20,cy-9,38,cy+9],shade,2);
   const tw=Math.min(65,row*.94),th=tw*.75;
   if(frame.spread||frame.get(l))g.drawImage(thumbs[i],55,cy-th/2,tw,th);
   else{g.fillStyle='#393d46';g.fillRect(55,cy-th/2,tw,th)}
   if(focus){g.strokeStyle=mint;g.strokeRect(54,cy-th/2-1,tw+2,th+2)}
   text(l.name,70+tw,cy,18,focus?'#eefffc':'#e0e5ec',focus,width-125-tw);
   if(focus){
    line([width-39,cy+8,width-37,cy+1,width-26,cy-10,width-21,cy-5,width-32,cy+6,width-39,cy+8],mint,2)
   }else text(String(i+1).padStart(2,'0'),width-42,cy,14,'#8a949f');
   g.globalAlpha=1;
  }
  g.fillStyle=mint;g.fillRect(0,896,width*t,4);g.restore()
 }
 function paintFrame(t){
  const f=movieAt(t);g.fillStyle='#fff';g.fillRect(0,0,w,h);
  if(f.spread){
   const b=f.spread;g.fillStyle='rgb('+[19,25,34].map(c=>Math.round(255+(c-255)*b)).join(',')+')';g.fillRect(0,0,w,h);
   stackScene(a,w,h,b,f.spin,64,100,f.selected,false,p>0);g.drawImage(art,0,0)
  }else{
   const dw=W*v,dh=H*v;
   composite(a,layers,f.get,dw,dh);g.drawImage(art,0,0,dw,dh,(w-dw)/2,(h-dh)/2,dw,dh)
  }
  if(p)panel(f,t);
  return out
 }
 return {out,paintFrame}
}
function videoDialog(){
 if(!tasks.length||!someVisible())return notify('Add some visible artwork to export a timelapse.');
 if(typeof MediaRecorder==='undefined'||!canvas.captureStream)return showModal('Video export unavailable','<p>Open Strata in a current desktop browser with video recording support, such as Chrome or Edge. You can still save the project or export a PNG.</p>');
 const formats=[['video/mp4;codecs=avc1.42002a','MP4'],['video/mp4','MP4'],['video/webm;codecs=vp9','WebM'],['video/webm;codecs=vp8','WebM'],['video/webm','WebM']].filter(([m])=>MediaRecorder.isTypeSupported(m)).filter((v,i,a)=>a.findIndex(f=>f[1]===v[1])===i);
 if(!formats.length)return showModal('Video export unavailable','<p>This browser has no supported MP4 or WebM encoder. Try a current desktop browser.</p>');
 showModal('Export timelapse',timeFields()+'<label class="field">Composition'+dropdown('composition',[['stack','With layers'],['image','Art only']],'stack')+'</label><label class="field">Format'+dropdown('format',formats,formats[0][0])+'</label><label class="field">Video width'+dropdown('limit',[[1280,'Up to 1280 px'],[1920,'Up to 1920 px']],'1280')+'</label><p>Keep this tab visible while the video records. Export takes about as long as playback.</p>',()=>{
  readSettings();const mime=$('format').value,limit=+$('limit').value,stack=$('composition').value==='stack';modal.close();record(mime,limit,stack);return false
 },'Export video')
}
function record(mime,limit,stack){
 toEdit();if(view3D)changeMode(false);exporting=true;
 showModal('Exporting timelapse','<p id="recordText">Preparing artwork…</p><progress id="done" value="0" max="1"></progress><div class="actions"><button id="stopExport" class="outlined">Cancel</button></div>');
 $('closeModal').hidden=true;
 let stream,rec,frameID,stopped=false,failed=false;const parts=[];
 function end(error){
  if(stopped)return;stopped=true;cancelAnimationFrame(frameID);exporting=false;
  stream?.getTracks().forEach(t=>t.stop());modal.close();invalidateReplay();
  if(error)showModal('Video could not be recorded','<p>Try a smaller video width or a different format. Your project is unchanged.</p>')
 }
 $('stopExport').onclick=()=>{end(false);if(rec?.state==='recording')rec.stop()};
 try{
  const {out,paintFrame}=movieRenderer(limit,stack);
  paintFrame(0);stream=out.captureStream(30);
  rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8500000});
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  rec.onerror=()=>end(true);
  rec.onstop=()=>{if(stopped)return;if(!parts.length||failed)return end(true);
   const file=new Blob(parts,{type:rec.mimeType||mime});end(false);download(file,mime.includes('mp4')?'.mp4':'.webm');notify('Video exported.')
  };
  let start;
  function draw(now){
   if(stopped)return;
   try{
    if(start===undefined){start=now;rec.start()}
    const t=clamp((now-start)/(duration*1000),0,1);paintFrame(t);
    $('recordText').textContent=out.width+' × '+out.height+' px · '+timeLabel(t*duration)+' / '+timeLabel(duration);
    $('done').value=t;
    if(t<1)frameID=requestAnimationFrame(draw);
    else setTimeout(()=>{if(!stopped&&rec.state==='recording')rec.stop()},90)
   }catch{failed=true;if(rec?.state==='recording')rec.stop();end(true)}
  }
  frameID=requestAnimationFrame(draw)
 }catch{end(true)}
}
