'use strict';
const $=id=>document.getElementById(id),canvas=$('gravityCanvas'),ctx=canvas.getContext('2d',{alpha:false});
const colors=[{name:'浅金',hex:'#f6d991'},{name:'浅海蓝',hex:'#7bc9b8'},{name:'深海蓝',hex:'#62abc7'},{name:'珊瑚橙',hex:'#dd855d'},{name:'落日金',hex:'#ef9c16'},{name:'玫瑰粉',hex:'#bf7792'}];
let selected=[4],art='flow',w=0,h=0,dpr=1,bounds={},sand=null,ball={},pend={},paused=false,time=0,lastTime=0,tiltOn=false,sensorReady=false,sensorTimer=null,motionAvailable=false;
let gx=0,gy=0,targetX=0,targetY=0,baseBeta=0,baseGamma=0,lastAngles=null,needsCalibrate=true,lastShake=-5,shake=0,drag=null,frameCount=0,seedNum=91241;
const rand=()=>{seedNum=(Math.imul(seedNum,1664525)+1013904223)>>>0;return seedNum/4294967296;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const bed=createBed();
function drawBase(){
 if(art!=='flow'){bed.init();return}
 const width=bounds.r-bounds.l,height=bounds.b-bounds.t;
 const scale=Math.min(2,Math.sqrt(680000/(width*height)));
 bed.surface.width=Math.ceil(width*scale);bed.surface.height=Math.ceil(height*scale)
}
/* Adapted from digital-sand-art-sun-manana/site/app.js (stamp, render)
   and site/wind.js (transport). Gravity supplies the direction and strength.
MIT License

Copyright (c) 2026 Anna-2026-maker

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
let pouring=true,dirty=true,storedFlow,impulseX=0,impulseY=0;
const pigments=colors.map(c=>[1,3,5].map(i=>parseInt(c.hex.slice(i,i+2),16)));
function makeFlow(old){
 const W=bed.surface.width,H=bed.surface.height,N=W*H;
 if(old&&old.W===W&&old.H===H)return old;
 const f={W,H,field:new Float32Array(N),source:new Float32Array(N),color:new Uint8Array(N),
  noise:new Uint8Array(N),image:bed.surface.getContext('2d').createImageData(W,H),
  left:W,right:0,top:H,bottom:0,painted:false};
 let v=827;
 for(let i=0;i<N;i++){
  v=(Math.imul(1664525,v)+1013904223)>>>0;f.noise[i]=v>>>24;
 }
 if(old?.painted){
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x,j=Math.floor((y+.5)*old.H/H)*old.W+Math.floor((x+.5)*old.W/W);
   f.field[i]=old.field[j];f.color[i]=old.color[j]
  }
  f.left=f.top=0;f.right=W;f.bottom=H;f.painted=true
 }
 return f
}
function radius(){return clamp(Math.min(bounds.r-bounds.l,bounds.b-bounds.t)*.125,38,82)}
function stamp(px,py,r,amount){
 const {W,H,field,noise,color}=sand;
 const scale=W/(bounds.r-bounds.l),gridX=(px-bounds.l)*scale,gridY=(py-bounds.t)*H/(bounds.b-bounds.t),gridRadius=r*scale;
 const x0=Math.max(0,Math.floor(gridX-gridRadius)),x1=Math.min(W,Math.ceil(gridX+gridRadius));
 const y0=Math.max(0,Math.floor(gridY-gridRadius)),y1=Math.min(H,Math.ceil(gridY+gridRadius));
 if(x1<=x0||y1<=y0)return;
 sand.left=Math.min(sand.left,x0);sand.top=Math.min(sand.top,y0);
 sand.right=Math.max(sand.right,x1);sand.bottom=Math.max(sand.bottom,y1);
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const d2=((x-gridX)**2+(y-gridY)**2)/(gridRadius*gridRadius);
  if(d2>=1)continue;
  const index=y*W+x,falloff=Math.pow(1-Math.sqrt(d2),1.7);
  const raw=field[index],mass=amount*falloff*(.72+noise[index]/255*.55);
  // Hold to thicken gradually. Leave small gaps even in denser areas.
  const added=mass*Math.max(0,1-raw/.54);
  if(!raw||rand()*(raw+added)<added)color[index]=selected[Math.floor(rand()*selected.length)];
  field[index]=raw+added
 }
 sand.painted=dirty=true
}
function paint(p,now){
 const dx=p.x-drag.x,dy=p.y-drag.y,distance=Math.hypot(dx,dy);
 if(!distance)return;
 const speed=distance/Math.max(1,now-drag.last),r=radius();
 const steps=Math.ceil(distance/(r*.12));
 const amount=(.0022+Math.max(0,1-speed/1.25)*.005)*7*distance/(steps*r*.12);
 for(let i=1;i<=steps;i++)stamp(drag.x+dx*i/steps,drag.y+dy*i/steps,r,amount);
 drag.last=now;drag.hold=0
}
function stepFlow(s){
 if(drag&&pouring){
  drag.hold+=s;
  const r=radius()*(1+Math.min(.72,drag.hold*.008));
  stamp(drag.x,drag.y,r,.008*s/(1+drag.hold*.02))
 }
 const ax=gx+impulseX,ay=gy+impulseY;
 impulseX*=Math.exp(-.13*s);impulseY*=Math.exp(-.13*s);
 const magnitude=Math.hypot(ax,ay);
 if(!sand.painted||magnitude<.075)return;
 const power=clamp((magnitude-.075)*Number($('strength').value),0,1.45);
 const scale=sand.W/(bounds.r-bounds.l),step=(1+power*5.6)*scale*Math.max(.6,s);
 const dx=ax/magnitude,dy=ay/magnitude;
 const rate=Math.min(.78,(.14+.56*power)*Math.min(1,s/.6));
 const {field,source,W,H,color,noise,left,right,top,bottom}=sand;
 source.set(field);
 const salt=(rand()*4294967296)>>>0;
 // Visit the downhill side first. Only move sand present at frame start.
 const ix=dx>0?-1:1,iy=dy>0?-1:1;
 const spread=Math.ceil(step+shake*6*scale+2);
 let l=W,t=H,r=0,b=0;
 for(let y=iy<0?bottom-1:top;y>=top&&y<bottom;y+=iy){
  for(let x=ix<0?right-1:left;x>=left&&x<right;x+=ix){
   const i=y*W+x,raw=source[i];
   if(raw<.00001)continue;
   const weight=.45+.55*noise[i]/255;
   let bits=Math.imul(i^salt,0x45d9f3b);
   bits=Math.imul(bits^(bits>>>16),0x45d9f3b)>>>0;
   const slip=step*(.68+(bits>>>24)/512),side=(((bits>>>16)&255)/255-.5)*(1.2+shake*7*scale);
   const tx=clamp(x+Math.round(dx*slip-dy*side),0,W-1);
   const ty=clamp(y+Math.round(dy*slip+dx*side),0,H-1);
   const j=ty*W+tx;
   if(j!==i){
    const amount=Math.max(0,Math.min(source[i]*rate*weight,field[i],1.45-field[j]));
    if(amount>0){
     if(!field[j]||(bits&65535)/65536*(field[j]+amount)<amount)color[j]=color[i];
     field[i]-=amount;field[j]+=amount
    }
   }
   l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1)
  }
 }
 sand.left=Math.max(0,l-spread);sand.top=Math.max(0,t-spread);
 sand.right=Math.min(W,r+spread);sand.bottom=Math.min(H,b+spread);
 dirty=true
}
function drawFlow(){
 const {W,H,field,noise,image,color}=sand,data=image.data;
 const pixels=new Uint32Array(data.buffer);
 pixels.fill(0xffeffbff);
 for(let y=sand.top;y<sand.bottom;y++)for(let x=sand.left;x<sand.right;x++){
  const i=y*W+x,raw=field[i],z=(noise[i]+.5)/256;
  if(raw<.28&&z>raw*3.65)continue;
  const slope=(field[x?i-1:i]-field[x<W-1?i+1:i])*.33+(field[y?i-W:i]-field[y<H-1?i+W:i])*.18;
  const grain=Math.min(1,raw*5.2)*(z-.5)*34;
  const absorb=1-Math.exp(-raw*5.1),edge=Math.min(28,Math.abs(slope)*145);
  const c=pigments[color[i]],p=i*4,opacity=.48+.52*absorb;
  const shade=slope*80+grain*.65+edge*.6-raw*32+((Math.imul(i,1597334677)>>>24)/255-.5)*38;
  data[p]=255+(c[0]-255)*opacity+shade;
  data[p+1]=251+(c[1]-251)*opacity+shade*.84;
  data[p+2]=239+(c[2]-239)*opacity+shade*.68
 }
 bed.surface.getContext('2d').putImageData(image,0,0);
 ctx.drawImage(bed.surface,bounds.l,bounds.t,bounds.r-bounds.l,bounds.b-bounds.t);
 if(!sand.painted){ctx.fillStyle='#875623';ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText(pouring?'选好颜色，按住这里撒沙':'先切换到撒沙，添加喜欢的颜色',w/2,(bounds.t+bounds.b)/2)}
}
function tool(on){
 dirty=true;pouring=on;
 $('pour').setAttribute('aria-pressed',String(on));$('push').setAttribute('aria-pressed',String(!on));
 $('hint').textContent=on?'选好沙色，快划轻撒，慢划或停留加深。':'在画布上拖动控制方向，松手让沙子停住。';
 $('caption').textContent=on?'倾斜手机或切换到推沙':'拖动越远，沙子滑得越快';
}
$('pour').onclick=()=>tool(true);$('push').onclick=()=>tool(false);
$('speed').oninput=()=>$('speedValue').textContent=$('speed').value+'%';
function reset(){const bw=bounds.r-bounds.l,bh=bounds.b-bounds.t;seedNum=91241;sand=null;drag=null;lastShake=-5;dirty=true;
ball={x:bounds.l+bw*.5,y:bounds.t+bh*.5,vx:0,vy:0,r:12};pend={x:bw*.36,y:bh*.1,vx:0,vy:bh*.65};time=shake=impulseX=impulseY=0;drawBase();if(art==="flow")sand=makeFlow();}
function resize(){const r=canvas.getBoundingClientRect(),oldW=w,oldH=h;if(Math.abs(w-r.width)<1&&Math.abs(h-r.height)<1)return;w=r.width;h=r.height;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);bounds={l:24,r:w-24,t:window.innerWidth<=720?115:171,b:h-87};if(oldW&&oldH&&art==='flow'){drawBase();sand=makeFlow(sand);dirty=true;}else reset();}
new ResizeObserver(resize).observe(canvas.parentElement);resize();
const quickColors=document.createElement('div');quickColors.className='colors';$('quick').prepend(quickColors);
function renderColors(){quickColors.replaceChildren();const el=$('colors');el.replaceChildren();for(let i=0;i<colors.length;i++){const c=colors[i],b=document.createElement('button');b.className='swatch';b.style.background=c.hex;b.title=c.name;b.setAttribute('aria-label',c.name);b.setAttribute('aria-pressed',String(selected.includes(i)));b.onclick=()=>{selected=[i];renderColors()};el.append(b);const copy=b.cloneNode(true);copy.onclick=b.onclick;quickColors.append(copy);}$('colorCount').textContent=selected.length===1?colors[selected[0]].name:selected.length+' 色混合';}
renderColors();
function setArt(value){if(value===art)return;if(art==='flow'){storedFlow=sand;}art=value;document.querySelectorAll('[data-art]').forEach(b=>{const on=b.dataset.art===art;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});const text={flow:['彩沙流动','彩沙流动','彩沙流动 · 倾斜与摇晃，让颜色相遇','在画面上拖动，或开启手机倾斜控制。'],ball:['钢珠留痕','钢珠留痕','钢珠留痕 · 滚动经过的地方，留下沙面沟痕','按住画布引导钢珠，或轻轻倾斜手机。'],pendulum:['摆锤漏沙','摆锤漏沙','摆锤漏沙 · 拉开漏斗、松手，等待沙线交织','拖动漏斗后松手，或倾斜手机推动摆锤。']}[art];$('artLabel').textContent=text[0];$('artTitle').textContent=text[1];$('caption').textContent=text[2];$('hint').textContent=text[3];$('pendulumControls').hidden=art!=='pendulum';$('colorHint').textContent=art==='flow'?'点色块选单色，选配色可混撒。换色保留画面。':'新颜色从下一道沙痕开始。';
 quickColors.hidden=art!=='flow';$('tools').hidden=art!=='flow';$('speedPanel').hidden=art!=='ball';$('quick').hidden=art==='pendulum';
 reset();if(art==='flow'){if(storedFlow)sand=makeFlow(storedFlow);storedFlow=null;tool(pouring)}
}
tool(true);
document.querySelectorAll('[data-art]').forEach(b=>b.onclick=()=>setArt(b.dataset.art));
$('ocean').onclick=()=>{selected=[0,1,2];renderColors();};$('sunset').onclick=()=>{selected=[0,3,4,5];renderColors();};
function disturb(amount){if(paused)return;dirty=true;shake=Math.min(1.5,amount);lastShake=time;const a=rand()*Math.PI*2;impulseX=Math.cos(a)*amount;impulseY=Math.sin(a)*amount;pend.vx+=(rand()-.5)*amount*200;pend.vy+=(rand()-.5)*amount*200;ball.vx+=(rand()-.5)*amount*12;ball.vy+=(rand()-.5)*amount*12;}
function orientation(e){if(!tiltOn||e.beta===null||e.gamma===null||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;lastAngles={beta:e.beta,gamma:e.gamma};if(needsCalibrate){baseBeta=e.beta;baseGamma=e.gamma;needsCalibrate=false;}sensorReady=true;clearTimeout(sensorTimer);let x=clamp((e.gamma-baseGamma)/35,-1,1),y=clamp((e.beta-baseBeta)/35,-1,1);const angle=(screen.orientation?.angle??window.orientation??0)*Math.PI/180;targetX=clamp(x*Math.cos(angle)+y*Math.sin(angle),-1,1);targetY=clamp(-x*Math.sin(angle)+y*Math.cos(angle),-1,1);$('inputState').textContent='LIVE · 手机倾斜';}
function motion(e){if(!tiltOn)return;const a=e.acceleration,b=e.accelerationIncludingGravity;
 const valid=v=>v&&[v.x,v.y,v.z].every(Number.isFinite);
 if(!valid(a)&&!valid(b))return;
 motionAvailable=true;
 const magnitude=valid(a)?Math.hypot(a.x,a.y,a.z):Math.abs(Math.hypot(b.x,b.y,b.z)-9.81);if(magnitude>11&&time-lastShake>.65)disturb(clamp(magnitude/20,.4,1.5));}
function stopTilt(){tiltOn=false;sensorReady=false;targetX=0;targetY=0;clearTimeout(sensorTimer);window.removeEventListener('deviceorientation',orientation);window.removeEventListener('devicemotion',motion);$('tilt').textContent='开启手机倾斜';$('inputState').textContent='手动控制';}
$('tilt').onclick=async()=>{if(tiltOn){stopTilt();$('status').textContent='已切换为手动控制，拖动圆盘或画面即可。';return;}if(!window.DeviceOrientationEvent){$('status').textContent='此浏览器不支持倾斜传感器，请使用手动圆盘。';return;}$('tilt').disabled=true;try{const O=window.DeviceOrientationEvent,M=window.DeviceMotionEvent;const requests=[];if(typeof O.requestPermission==='function')requests.push(O.requestPermission());else requests.push(Promise.resolve('granted'));if(typeof M?.requestPermission==='function')requests.push(M.requestPermission());else requests.push(Promise.resolve('granted'));const [o,m]=await Promise.all(requests);if(o!=='granted')throw new Error('denied');motionAvailable=false;tiltOn=true;needsCalibrate=true;sensorReady=false;window.addEventListener('deviceorientation',orientation);if(m==='granted')window.addEventListener('devicemotion',motion);$('tilt').textContent='关闭手机倾斜';$('inputState').textContent='等待传感器';$('status').textContent='保持舒适的持握角度，首次读数将作为水平基准。'+(m!=='granted'?'摇晃权限未开启，倾斜仍可使用。':'');sensorTimer=setTimeout(()=>{if(!sensorReady){stopTilt();$('status').textContent='尚未收到倾斜数据，已切换为手动控制。请在支持传感器的手机浏览器中重试。';}},4500);}catch(e){stopTilt();$('status').textContent='未能获得运动与方向权限，可在浏览器设置中允许后重试，或使用手动圆盘。';}finally{$('tilt').disabled=false;}};
$('calibrate').onclick=()=>{if(tiltOn&&lastAngles){baseBeta=lastAngles.beta;baseGamma=lastAngles.gamma;}targetX=targetY=gx=gy=0;$('status').textContent='已以当前持握角度回正。';};
function setManual(x,y){if(tiltOn)stopTilt();targetX=clamp(x,-1,1);targetY=clamp(y,-1,1);$('inputState').textContent='手动控制';}
const pad=$('pad');pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);movePad(e);};function movePad(e){if(!pad.hasPointerCapture(e.pointerId))return;const r=pad.getBoundingClientRect();setManual((e.clientX-r.left-r.width/2)/(r.width*.37),(e.clientY-r.top-r.height/2)/(r.height*.37));}pad.onpointermove=movePad;pad.onpointerup=pad.onpointercancel=()=>{targetX=targetY=0;};pad.onkeydown=e=>{const d=.15;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();else return;setManual(e.key===' '?0:targetX+(e.key==='ArrowLeft'?-d:e.key==='ArrowRight'?d:0),e.key===' '?0:targetY+(e.key==='ArrowUp'?-d:e.key==='ArrowDown'?d:0));};
function point(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
canvas.onpointerdown=e=>{
 if(paused||drag)return;const p=point(e);if(p.y<bounds.t||p.y>bounds.b||p.x<bounds.l||p.x>bounds.r)return;
 canvas.setPointerCapture(e.pointerId);drag={...p,id:e.pointerId,hold:0,last:e.timeStamp};
 if(art==='flow'&&pouring)stamp(p.x,p.y,radius(),.105);
 if(art==='pendulum')canvas.onpointermove(e);
};
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||paused)return;
 const p=point(e);
 if(art==='flow'&&!pouring){setManual((p.x-drag.x)/95,(p.y-drag.y)/95);return}
 if(art==='flow'){
 paint(p,e.timeStamp);
 }
 drag.x=p.x;drag.y=p.y;
 if(art==='pendulum'){pend.x=clamp(p.x-w/2,-(bounds.r-bounds.l)*.46,(bounds.r-bounds.l)*.46);pend.y=clamp(p.y-(bounds.t+bounds.b)/2,-(bounds.b-bounds.t)*.46,(bounds.b-bounds.t)*.46);pend.vx=pend.vy=0}
};
function release(){if(!drag)return;if(drag&&art==='pendulum'){pend.vx=-pend.y*.6;pend.vy=pend.x*.6;}drag=null;if(!tiltOn)targetX=targetY=0;}canvas.onpointerup=canvas.onpointercancel=release;
function traceBall(x,y,nx,ny){
 const d=Math.hypot(nx-x,ny-y);if(d<.001)return;
 const steps=Math.ceil(d/.65),c=selected[Math.floor(time*.7)%selected.length];
 for(let i=1;i<=steps;i++)bed.dab(x+(nx-x)*i/steps,y+(ny-y)*i/steps,ball.r*1.22,c,0,true)
}
function stepBall(s){
 const ox=ball.x,oy=ball.y,limit=Number($('speed').value)*.042;
 let x=gx*Number($('strength').value),y=gy*Number($('strength').value);
 if(drag){x=(drag.x-ox)/38;y=(drag.y-oy)/38}
 const len=Math.hypot(x,y),scale=len<.035?0:limit/Math.max(1,len),ease=1-Math.exp(-s/(len<.035?3:7));
 ball.vx+=(x*scale-ball.vx)*ease;ball.vy+=(y*scale-ball.vy)*ease;
 const max=limit/Math.max(limit,Math.hypot(ball.vx,ball.vy));
 ball.x=clamp(ox+ball.vx*s*max,bounds.l+ball.r,bounds.r-ball.r);
 ball.y=clamp(oy+ball.vy*s*max,bounds.t+ball.r,bounds.b-ball.r);
 traceBall(ox,oy,ball.x,ball.y)
}
function stepPendulum(dt){if(drag)return;const strength=Number($('strength').value)*1.8,ratio=Number($('ratio').value),cx=w/2,cy=(bounds.t+bounds.b)/2;for(let n=0;n<3;n++){const step=dt/3,ox=pend.x,oy=pend.y;pend.vx+=(-(pend.x-gx*45)*2.3*strength-pend.vx*.012)*step;pend.vy+=(-(pend.y-gy*45)*2.3*ratio*ratio*strength-pend.vy*.012)*step;pend.x+=pend.vx*step;pend.y+=pend.vy*step;const maxX=(bounds.r-bounds.l)*.46,maxY=(bounds.b-bounds.t)*.46;if(Math.abs(pend.x)>maxX){pend.x=clamp(pend.x,-maxX,maxX);pend.vx*=-.7;}if(Math.abs(pend.y)>maxY){pend.y=clamp(pend.y,-maxY,maxY);pend.vy*=-.7;}const distance=Math.hypot(pend.x-ox,pend.y-oy),dots=Math.max(1,Math.ceil(distance/.8));
 const color=selected[Math.floor(time*.4)%selected.length];
 for(let i=1;i<=dots;i++){
  const t=i/dots;
  bed.dab(cx+ox+(pend.x-ox)*t,cy+oy+(pend.y-oy)*t,5.6,color,Math.min(.22,step*42/dots))
 }
}}
function draw(){ctx.fillStyle='#fffbef';ctx.fillRect(0,0,w,h);ctx.fillStyle=art==='ball'?'#ded1af':'#fffbef';ctx.fillRect(bounds.l,bounds.t,bounds.r-bounds.l,bounds.b-bounds.t);ctx.save();ctx.beginPath();ctx.rect(bounds.l,bounds.t,bounds.r-bounds.l,bounds.b-bounds.t);ctx.clip();if(art==='flow'){drawFlow();}else{bed.display();if(art==='ball'){ctx.shadowColor='#0008';ctx.shadowBlur=10;ctx.shadowOffsetY=4;const g=ctx.createRadialGradient(ball.x-4,ball.y-5,1,ball.x,ball.y,ball.r);g.addColorStop(0,'#fff');g.addColorStop(.25,'#d2d9da');g.addColorStop(.6,'#6f7f82');g.addColorStop(.85,'#e0e5df');g.addColorStop(1,'#3b4449');ctx.fillStyle=g;ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);ctx.fill();}else{const x=w/2+pend.x,y=(bounds.t+bounds.b)/2+pend.y;ctx.strokeStyle='#9b6c3c77';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(w/2,bounds.t-20);ctx.lineTo(x,y);ctx.stroke();ctx.fillStyle='#b7731f';ctx.beginPath();ctx.moveTo(x-10,y-20);ctx.lineTo(x+10,y-20);ctx.lineTo(x+2,y);ctx.lineTo(x-2,y);ctx.closePath();ctx.fill();ctx.fillStyle='#fff0c9';ctx.beginPath();ctx.arc(x,y+4,2,0,Math.PI*2);ctx.fill();}}ctx.restore();ctx.strokeStyle='#a7b99b50';ctx.lineWidth=1;ctx.strokeRect(bounds.l,bounds.t,bounds.r-bounds.l,bounds.b-bounds.t);}
const indicator=document.querySelector('#compass i'),bar=document.querySelector('#strengthBar i');
function ui(){
 const m=Math.hypot(gx,gy),power=Math.min(1,m),angle=Math.round(power*35);
 
 $('motionState').textContent=paused?'已定格':shake>.13?'摇晃中':drag&&art==='flow'&&pouring?'正在撒沙':drag&&art==='ball'?'引导钢珠':drag&&art==='pendulum'?'松手起摆':m<.085?'水平':(gx<-.055?'左':gx>.055?'右':'')+(gy<-.055?'上':gy>.055?'下':'')+'倾斜';
 indicator.style.transform='translate('+gx*9/Math.max(1,m)+'px,'+gy*9/Math.max(1,m)+'px)';
 bar.style.width=Math.round(Math.min(1,Math.max(power,shake))*100)+'%';
 $('forceValue').textContent=angle+'°';
const reach=pad.clientWidth*.36;$('padDot').style.transform=`translate(${gx*reach}px,${gy*reach}px)`;$('tiltReading').textContent=Math.hypot(gx,gy)<.03?'水平 · 0°':`${gx<-.05?'左':gx>.05?'右':''}${gy<-.05?'上':gy>.05?'下':''}倾斜 · ${Math.round(Math.min(1,Math.hypot(gx,gy))*35)}°`;$('motionReading').textContent=shake>.1?'摇晃推动中':tiltOn?(motionAvailable?'倾斜 / 摇晃已连接':sensorReady?'倾斜已连接':'等待传感器'):'拖动控制 · 松手回正';pad.setAttribute('aria-valuenow',String(Math.round(Math.min(1,Math.hypot(gx,gy))*100)));pad.setAttribute('aria-valuetext',$('tiltReading').textContent);}
function frame(now){const dt=Math.min(art==="flow"?.04:.085,(now-lastTime)/1000||.016);lastTime=now;time+=dt;gx+=(targetX-gx)*Math.min(1,dt*13);gy+=(targetY-gy)*Math.min(1,dt*13);shake*=Math.exp(-dt*3);if(!paused){if(art==='flow')stepFlow(dt*60);else if(art==='ball'){const steps=Math.ceil(dt*60);for(let n=0;n<steps;n++)stepBall(dt*60/steps)}else stepPendulum(dt);}if((!paused&&art!=="flow")||dirty){draw();dirty=false}ui();requestAnimationFrame(frame);}requestAnimationFrame(frame);
$('strength').oninput=()=>$('strengthValue').textContent=Number($('strength').value).toFixed(1)+'×';$('ratio').oninput=()=>$('ratioValue').textContent='1 : '+Number($('ratio').value).toFixed(2);$('reset').onclick=()=>{reset();if(art==='flow')tool(true)};$('pause').onclick=()=>{release();paused=!paused;$('pause').textContent=paused?'继续作画':'暂停画面';};
$('save').onclick=()=>{if(art==='flow'&&!sand.painted){$('caption').textContent='请先在画布上撒沙';return}const out=document.createElement('canvas');out.width=Math.round((bounds.r-bounds.l)*dpr);out.height=Math.round((bounds.b-bounds.t)*dpr);draw();const exportCtx=out.getContext('2d');exportCtx.fillStyle=art==='ball'?'#ded1af':'#fffbef';exportCtx.fillRect(0,0,out.width,out.height);exportCtx.drawImage(bed.surface,0,0,out.width,out.height);out.toBlob(blob=>{if(!blob){$('status').textContent='保存失败，请重试。';return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='重力沙画-'+art+'-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);$('status').textContent='作品已导出为 PNG，可在下载中查看。';},'image/png');};
$('help').onclick=()=>$('guide').showModal();$('closeHelp').onclick=()=>$('guide').close();window.addEventListener('orientationchange',()=>{needsCalibrate=true;});window.addEventListener('pagehide',stopTilt);document.addEventListener('visibilitychange',()=>{lastTime=performance.now();if(document.hidden){targetX=targetY=0;drag=null;}});
