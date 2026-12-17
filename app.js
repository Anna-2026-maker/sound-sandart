'use strict';
const $=id=>document.getElementById(id),canvas=$('sand'),ctx=canvas.getContext('2d',{alpha:false});
const plate=document.createElement('canvas'),bc=plate.getContext('2d'),tau=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
let side,image,field,noise,mode='resonance',demo=true,paused=false,dirty=true;
let level=0,pitch=0,tone=180,bright=.35,pulse=0,phase=0,clock=0,quiet=1,lastSwitch=-1,voice=false;
let audio,stream,analyser,wave,bins,source,busy=false;
const count=innerWidth<720?66000:112000;
const array=()=>new Float32Array(count);
const x=array(),y=array(),tx=array(),ty=array(),dx=array(),dy=array(),dust=array();
const modes=[[1,3],[2,4],[1,5],[3,5],[2,6],[1,7],[4,6],[3,7],[2,8],[5,7],[3,9],[4,10]];
let pattern=2,variant=0;
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
 canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
 side=Math.round(clamp(Math.min(w,h)*1.25,500,1000));
 plate.width=plate.height=side;image=bc.createImageData(side,side);
 field=new Float32Array(side*side);noise=Float32Array.from({length:side*side},Math.random);dirty=true
}
new ResizeObserver(resize).observe(canvas);resize();
// Sample low-amplitude regions of a standing wave in angular order.
// Reassign each grain within its sector to keep travel continuous.
function shape(){
 const [m,n]=modes[pattern],k=3+pattern%7,sign=variant%2?1:-1;
 const bins=480,weights=new Float32Array(241);
 for(let j=0;j<bins;j++){
  const a=tau*j/bins,u=Math.cos(a),v=Math.sin(a);
  let total=0;
  for(let r=1;r<=240;r++){
   const t=r/240,X=(u*t*.96+1)*Math.PI/2,Y=(v*t*.96+1)*Math.PI/2;
   let f=Math.cos(m*X)*Math.cos(n*Y)+sign*Math.cos(n*X)*Math.cos(m*Y);
   if(mode==='scatter')f=Math.sin((3+pattern%4)*Math.PI*t+1.1*Math.cos(k*a)*t);
   if(mode==='gather')f=Math.sin(9*t+1.55*Math.sin(k*a+3*t));
   const band=1/(1+f*f*115);
   total+=t*(.002+band*band)*clamp((1-t)*22);weights[r]=total;
  }
  for(let i=Math.floor(j*count/bins);i<Math.floor((j+1)*count/bins);i++){
   let l=1,h=240,q=dust[i]*total;
   while(l<h){let mid=(l+h)>>1;if(weights[mid]<q)l=mid+1;else h=mid}
   const radius=(l+Math.random()-.5)/240,theta=tau*i/count;
   tx[i]=radius*Math.cos(theta);ty[i]=radius*Math.sin(theta)
  }
 }
 dirty=true
}
const fromX=array(),fromY=array(),radius=array();
let growth=0,pressure=0,pitchCurve=0,travel=0;
function destination(){
 fromX.set(x);fromY.set(y);growth=0;
 pattern=(pattern+1+Math.floor(clamp((tone-95)/360)*4+bright*2))%modes.length;
 variant++;shape()
}
function seed(){
 for(let i=0;i<count;i++){dust[i]=Math.random();dx[i]=Math.random()-.5;dy[i]=Math.random()-.5;radius[i]=Math.sqrt(dust[i])}
 shape();
 for(let i=0;i<count;i++){x[i]=tx[i]*.84+dx[i]*.04;y[i]=ty[i]*.84+dy[i]*.04}
 pressure=0;pitchCurve=0;travel=0;phase=0;destination()
}
seed();
function advance(dt){
 const energy=Math.sqrt(level);
 pressure+=(level-pressure)*(1-Math.exp(-dt*2.6));
 pitchCurve+=(clamp(Math.log2(tone/195),-1,1)-pitchCurve)*(1-Math.exp(-dt*1.65));
 phase+=dt*(.16+.63*energy);
 travel+=dt*energy*(.12+.15*bright);
 growth+=dt*energy*(.115+.045*bright);
 // Slow, overlapping changes. A syllable bends the current drawing.
 const mix=growth*growth*(3-2*growth);
 const scale=mode==='gather'?1-.42*pressure:mode==='scatter'?.78+.22*pressure:.91+.08*pressure;
 const turn=.3*pitchCurve+.15*Math.sin(phase),twist=.53*Math.sin(phase*.77)+.25*pitchCurve;
 const response=1-Math.exp(-dt*4);
 for(let i=0;i<count;i++){
  const a=fromX[i]+(tx[i]-fromX[i])*mix,b=fromY[i]+(ty[i]-fromY[i])*mix;
  const angle=travel+turn+twist*(radius[i]-.48);
  const c=Math.cos(angle)*scale,s=Math.sin(angle)*scale;
  const bend=pressure*.13;
  x[i]+=(a*c-b*s+bend*Math.sin(4*b+phase)*(.85-a*a)-x[i])*response;
  y[i]+=(b*c+a*s+bend*Math.sin(4*a-phase)*(.85-b*b)-y[i])*response
 }
 if(growth>=1){fromX.set(tx);fromY.set(ty);growth=0;pattern=(pattern+1+Math.round(clamp(tone/400)*5+bright*2))%12;variant++;shape()}
 dirty=true
}
// Original sand table's density, fixed grain threshold, slope and transmitted light.
function draw(){
 const N=side,data=image.data,amp=N*N/count*.082,scatter=voice&&!paused?.004+level*.009+pulse*.009:.004;
 field.fill(0);
 for(let i=0;i<count;i++){
  const px=(.5+.466*(x[i]+scatter*(dx[i]*Math.sin(phase*22))))*N,py=(.5+.466*(y[i]+scatter*(dy[i]*Math.cos(phase*22))))*N;
  const a=px|0,b=py|0;if(a<1||b<1||a>=N-1||b>=N-1)continue;
  const j=b*N+a,u=px-a,v=py-b;
  field[j]+=amp*(1-u)*(1-v);field[j+1]+=amp*u*(1-v);
  field[j+N]+=amp*(1-u)*v;field[j+N+1]+=amp*u*v
 }
 for(let i=0,p=0;i<field.length;i++,p+=4){
  const raw=field[i],z=noise[i];
  if(!raw||z>raw*3.65){data[p]=255;data[p+1]=251;data[p+2]=239;data[p+3]=255;continue}
  const slope=(field[i-1]-field[i+1])*.33+(field[i-N]-field[i+N])*.18;
  const grain=Math.min(1,raw*5.2)*(z-.5)*42,absorb=1-Math.exp(-raw*4.2),edge=Math.min(28,Math.abs(slope)*145);
  const light=clamp(slope*62,-28,28)+grain+edge*.45;
  data[p]=255-93*absorb*absorb+light;data[p+1]=245-163*absorb+light*.77;data[p+2]=176-151*absorb+light*.34;data[p+3]=255
 }
 bc.putImageData(image,0,0);const W=canvas.width,H=canvas.height,d=H/canvas.clientHeight;
 const top=(innerWidth<=720?65:97)*d,bottom=(innerWidth<=720?90:110)*d;
 const size=Math.min(W*.99,H-top-bottom);
 ctx.fillStyle='#fffbef';ctx.fillRect(0,0,W,H);ctx.drawImage(plate,(W-size)/2,top+(H-top-bottom-size)/2,size,size);dirty=false
}
const bars=Array.from({length:29},()=>$('waveform').appendChild(document.createElement('i')));
let lastPitch=-1,lastHit=-1,hold=0,history=new Float32Array(29),prev=0,display=0;
function fundamental(buf,sr){
 let best=0,lag=0,fall=false,old=1;
 for(let t=Math.floor(sr/880);t<Math.min(1024,sr/73);t+=2){
  let a=0,b=0,c=0;
  for(let i=0;i<1024;i+=4){const p=buf[i],q=buf[i+t];a+=p*p;b+=q*q;c+=p*q}
  const score=c/Math.sqrt(a*b+1e-14);
  if(score<.4)fall=true;
  if(fall&&score>best){best=score;lag=t}
  if(best>.78&&score<old-.001)break;old=score
 }
 return best>.59?sr/lag:0
}
function listen(dt){
 let input=0;
 if(busy){pitch=0}else if(demo){
  input=(.37+.26*Math.sin(clock*4)+.23*Math.sin(clock*8))*(clock%5<4.55?1:0);
  pitch=135+44*Math.floor(clock*1.2%6);bright=.45+.36*Math.sin(clock*2)
 }else if(stream&&audio.state==='running'){
  analyser.getFloatTimeDomainData(wave);let energy=0;
  for(let i=wave.length-768;i<wave.length;i++)energy+=wave[i]*wave[i];
  const rms=Math.sqrt(energy/768);
  input=clamp(Math.log1p(Math.max(0,rms*Number($('sensitivity').value)-.003)*125)/3.55);
  if(clock-lastPitch>.047){
   lastPitch=clock;pitch=input>.035?fundamental(wave,audio.sampleRate):0;
   analyser.getByteFrequencyData(bins);let hi=0,sum=0;
   for(let i=2;i<180;i++){sum+=bins[i];if(i>35)hi+=bins[i]}
   bright=hi/(sum+1)
  }
 }else pitch=0;
 const hit=input>.065&&(quiet>.11||input-level>.15)&&clock-lastHit>.155;
 level+=(input-level)*(1-Math.exp(-dt*(input>level?100:14)));
 quiet=input>.035?0:quiet+dt;
 if(hit){pulse=1;lastHit=clock;hold=.38}
 else pulse*=Math.exp(-dt*8);
 hold=Math.max(0,hold-dt);
 voice=level>.035||hold>0;
 if(pitch>0)tone=pitch;
 if(!paused&&voice&&!busy){
  advance(dt)
 }
 if(clock-display>.025){
  display=clock;history.copyWithin(0,1);history[28]=level;
  for(let i=0;i<29;i++)bars[i].style.height=(3+history[i]*27)+'px';
  const pct=Math.round(level*100)+'%';
  $('loud').textContent=$('volume').textContent=$('meter').style.width=pct;
  $('heard').textContent=demo?'演示中':stream?(voice?'听到了':'请发声'):'未开启';
  $('beat').textContent=pulse>.25?'脉冲':voice?'持续':'安静';
  $('pitch').textContent=voice&&pitch?Math.round(pitch)+' Hz':'—'
 }
}
function frame(now){
 const dt=clamp((now-prev)/1000,.001,.052);prev=now;clock+=dt;
 listen(dt);if(dirty)draw();captureFrame(now);requestAnimationFrame(frame)
}
requestAnimationFrame(frame);
const film=document.createElement('canvas'),fc=film.getContext('2d');
film.width=film.height=960;
let recorder=null,videoTrack=null,parts=[],clip=null,format='MP4',finished=false,started=0,lastFrame=-999,elapsed=0,sessionDate=new Date(),issue='';
function captureFrame(now){
 if(recorder?.state!=='recording'||now-lastFrame<39)return;
 lastFrame=now;fc.drawImage(plate,0,0,960,960);
 const seconds=Math.floor((elapsed+performance.now()-started)/1000);
 $('canvasState').textContent='● 录制中  '+String(Math.floor(seconds/60)).padStart(2,'0')+'∶'+String(seconds%60).padStart(2,'0')
}
function update(){
 $('mic').textContent=busy?'准备中…':stream?'结束创作':finished?'开始新作品':'开始创作 · 开启麦克风';
 $('mic').disabled=busy;$('demo').hidden=!!stream||finished||busy;
 $('demo').textContent=demo?'停止演示':'体验演示';
 $('canvasState').classList.toggle('live',!!stream);
 $('canvasState').textContent=busy?'准备中':finished?'作品已完成':paused?'已暂停':stream?(recorder?'● 录制中':'麦克风已开启'):demo?'模拟声音 · 演示中':'等待开启';
 $('sourceLabel').textContent=stream?'麦克风输入':demo?'演示输入':'无输入';
 $('pause').textContent=paused?'继续创作':'暂停画面';
 $('pause').disabled=$('shuffle').disabled=busy||finished;
 for(const b of document.querySelectorAll('[data-mode]'))b.disabled=busy||finished;
 $('poster').disabled=busy;$('video').disabled=busy||(!recorder&&!clip);
 $('video').innerHTML=(finished?'下载原声视频':'完成并导出视频')+' <span>'+format+'</span>';
 $('poster').innerHTML=(finished?'导出作品海报':'完成并导出海报')+' <span>JPG</span>';
}
function release(){
 stream?.getTracks().forEach(t=>t.stop());videoTrack?.stop();
 source?.disconnect();audio?.close().catch(()=>{});audio=stream=source=analyser=videoTrack=null;
 level=pitch=pulse=hold=0;quiet=1;history.fill(0)
}
function startRecording(){
 parts=[];issue='';elapsed=0;lastFrame=-999;
 if(!film.captureStream||!window.MediaRecorder)return false;
 fc.drawImage(plate,0,0,960,960);
 videoTrack=film.captureStream(24).getVideoTracks()[0];
 const tracks=new MediaStream([videoTrack,stream.getAudioTracks()[0]]);
 for(const mimeType of ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/mp4;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']){
  if(!MediaRecorder.isTypeSupported(mimeType))continue;
  try{
   const rec=new MediaRecorder(tracks,{mimeType,videoBitsPerSecond:5500000,audioBitsPerSecond:128000});
   rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
   rec.onerror=()=>{issue='录制中断，视频可能不完整。'};
   rec.onstop=()=>{
    if(rec!==recorder)return;
    const type=rec.mimeType||parts[0]?.type||mimeType;
    format=type.includes('mp4')?'MP4':'WebM';
    clip=parts.length?new Blob(parts,{type:type.split(';')[0]}):null;
    parts=[];recorder=null;
    if(!busy){issue='录制意外中断，请保存现有作品。';finish()}
   };
   rec.start(1000);started=performance.now();recorder=rec;
   format=mimeType.includes('mp4')?'MP4':'WebM';return true
  }catch{}
 }
 videoTrack.stop();return false
}
async function begin(){
 demo=false;busy=true;finished=false;paused=false;clip=null;issue='';format='MP4';update();release();
 $('status').textContent='允许麦克风访问后，画面和原声会同步开始录制。';
 try{
  audio=new (window.AudioContext||window.webkitAudioContext)();await audio.resume();
  stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  source=audio.createMediaStreamSource(stream);analyser=audio.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.3;
  wave=new Float32Array(2048);bins=new Uint8Array(1024);source.connect(analyser);
  stream.getAudioTracks()[0].onended=()=>{issue='麦克风连接中断。';finish()};
  $('artist').value='';sessionDate=new Date();pattern=2;variant=0;tone=180;bright=.35;lastPitch=lastHit=-1;voice=false;seed();draw();
  const ok=startRecording();
  $('status').textContent=ok?(format==='MP4'?'正在本机录制画面与原声。慢慢哼唱，让沙纹生长。':'此浏览器仅支持 WebM，正在录制画面和原声。'):'浏览器不支持录制，当前仅能保存图片。'
 }catch{release();$('status').textContent='麦克风未连接，请在浏览器里允许访问后重试。'}
 finally{busy=false;update()}
}
async function finish(){
 if(finished||busy)return;
 busy=true;demo=false;paused=true;update();
 if(recorder){
  const rec=recorder;
  await new Promise(resolve=>{
   rec.addEventListener('stop',resolve,{once:true});
   if(rec.state!=='inactive')rec.stop()
  })
 }
 release();finished=true;busy=false;update();
 $('status').textContent=issue||(clip?'创作已完成，可分别下载海报和原声视频。':'画面已定格，可以导出作品海报。')
}
$('mic').onclick=()=>stream?finish():finished?$('again').showModal():begin();
$('back').onclick=()=>$('again').close();
$('restart').onclick=()=>{$('again').close();begin()};
$('demo').onclick=()=>{demo=!demo;paused=false;release();$('status').textContent='开始创作后会在本机录制沙画与麦克风原声。';update()};
const captions={resonance:'共振沙纹 · 改变音高，沙纹缓慢扭转',scatter:'声浪扩散 · 提高音量，向外展开',gather:'声音聚沙 · 持续发声，向内聚拢'};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
 if(mode===b.dataset.mode)return;
 mode=b.dataset.mode;for(const el of document.querySelectorAll('[data-mode]'))el.classList.toggle('active',el===b);
 $('caption').textContent=captions[mode];if(stream){
 for(let i=0;i<count;i++){fromX[i]+=(tx[i]-fromX[i])*growth;fromY[i]+=(ty[i]-fromY[i])*growth}
 growth=0;shape()
 }else seed()
};
$('shuffle').onclick=()=>{variant++;pattern=(pattern+3)%12;seed()};
$('pause').onclick=()=>{
 paused=!paused;
 if(recorder&&paused){elapsed+=performance.now()-started;recorder.pause()}
 else if(recorder){recorder.resume();started=performance.now()}
 if(stream)$('status').textContent=paused?'画面与录制已暂停。':'继续创作中。';
 update()
};
$('sensitivity').oninput=()=>$('sensitivityValue').textContent=Number($('sensitivity').value).toFixed(1)+'×';
function download(blob,ext){
 if(!blob){$('status').textContent='导出失败，请重试。';return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='声音沙画-'+Date.now()+'.'+ext;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('save').onclick=()=>plate.toBlob(blob=>download(blob,'png'));
$('video').onclick=async()=>{await finish();if(clip)download(clip,format.toLowerCase());else $('status').textContent='没有可导出的视频，请检查麦克风或录制权限。'};
function proof(){
 const g=$('proof').getContext('2d'),name=$('artist').value.trim();
 g.fillStyle='#fffbef';g.fillRect(0,0,2100,1500);g.drawImage(plate,35,35,1430,1430);
 g.fillStyle='#dbc9a6';g.fillRect(1498,128,2,1244);
 const label=(str,y,size,color='#523619',weight=400)=>{
  g.fillStyle=color;g.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  g.fillText(str,1580,y,425)
 };
 label('声沙   /   SOUND SAND',177,29,'#a3651e',500);
 label('声音沙画',311,78,'#47301b',500);
 label(captions[mode].split(' · ')[0],389,38);
 if(name){label('创作者   /   ARTIST',1120,27,'#a3651e');label(name,1206,55)}
 label([sessionDate.getFullYear(),String(sessionDate.getMonth()+1).padStart(2,'0'),String(sessionDate.getDate()).padStart(2,'0')].join('  /  '),1350,32)
}
$('poster').onclick=async()=>{if(stream)await finish();else if(!finished){paused=true;update()}proof();$('posterBox').showModal()};
$('artist').oninput=proof;
$('dismiss').onclick=()=>$('posterBox').close();
$('posterForm').onsubmit=e=>{e.preventDefault();proof();$('proof').toBlob(blob=>download(blob,'jpg'),'image/jpeg',.97);$('posterBox').close()};
$('help').onclick=()=>$('guide').showModal();$('closeHelp').onclick=()=>$('guide').close();
window.addEventListener('pagehide',()=>{if(stream)finish()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream&&!paused&&!busy)$('pause').click()});
update()
