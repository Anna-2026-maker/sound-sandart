'use strict';
const $=id=>document.getElementById(id),canvas=$('gravityCanvas'),ctx=canvas.getContext('2d',{alpha:false});
const colors=[{name:'浅金',hex:'#f6d991'},{name:'浅海蓝',hex:'#7bc9b8'},{name:'深海蓝',hex:'#62abc7'},{name:'珊瑚橙',hex:'#dd855d'},{name:'落日金',hex:'#ef9c16'},{name:'玫瑰粉',hex:'#bf7792'}];
let selected=[4],art='flow',w=0,h=0,dpr=1,bounds={},sand=[],ball={},pend={},paused=false,time=0,lastTime=0,tiltOn=false,sensorReady=false,sensorTimer=null,motionAvailable=false;
let gx=0,gy=0,targetX=0,targetY=0,baseBeta=0,baseGamma=0,lastAngles=null,needsCalibrate=true,lastShake=-5,shake=0,drag=null,frameCount=0,seedNum=91241;
const rand=()=>{seedNum=(seedNum*1664525+1013904223)>>>0;return seedNum/4294967296;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const bed=createBed();
function drawBase(){bed.init()}
let pouring=true,rest=0,dirty=true,storedFlow=[],storedBounds;
const grainSize=()=>Math.min(3.25,Math.max(1.8,(bounds.r-bounds.l)/205));
function deposit(x,y,count){
 const radius=grainSize()*6.4;
 const limit=Math.min(8500,Math.floor((bounds.r-bounds.l)*(bounds.b-bounds.t)/(grainSize()**2*4.6)));
 if(sand.length>=limit){$('caption').textContent='沙量已满，可推沙或重新开始';return}
 for(let i=0;i<count&&sand.length<limit;i++){
  const a=rand()*Math.PI*2,r=radius*Math.sqrt(rand());
  sand.push({x:clamp(x+r*Math.cos(a),bounds.l+3,bounds.r-3),y:clamp(y+r*Math.sin(a),bounds.t+3,bounds.b-3),vx:0,vy:0,c:selected[Math.floor(rand()*selected.length)]})
 }
 rest=0;dirty=true;
}
function tool(on){
 dirty=true;pouring=on;
 $('pour').setAttribute('aria-pressed',String(on));$('push').setAttribute('aria-pressed',String(!on));
 $('hint').textContent=on?'选好沙色，按住或拖动画布撒沙。':'在画布上拖动控制方向，松手让沙子停住。';
 $('caption').textContent=on?'倾斜手机或切换到推沙':'拖动越远，沙子滑得越快';
}
$('pour').onclick=()=>tool(true);$('push').onclick=()=>tool(false);
$('speed').oninput=()=>$('speedValue').textContent=$('speed').value+'%';
function reset(){const bw=bounds.r-bounds.l,bh=bounds.b-bounds.t;seedNum=91241;sand=[];drag=null;lastShake=-5;rest=0;dirty=true;
ball={x:bounds.l+bw*.5,y:bounds.t+bh*.5,vx:0,vy:0,r:12};pend={x:bw*.36,y:bh*.1,vx:0,vy:bh*.65};time=0;drawBase();}
function fitSand(list,from){for(const p of list){p.x=bounds.l+(p.x-from.l)*(bounds.r-bounds.l)/(from.r-from.l);p.y=bounds.t+(p.y-from.t)*(bounds.b-bounds.t)/(from.b-from.t)}}
function resize(){const r=canvas.getBoundingClientRect(),oldW=w,oldH=h,previous=bounds;if(Math.abs(w-r.width)<1&&Math.abs(h-r.height)<1)return;w=r.width;h=r.height;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);bounds={l:24,r:w-24,t:window.innerWidth<=720?115:171,b:h-87};if(oldW&&oldH&&art==='flow'){bed.init();fitSand(sand,previous);dirty=true;rest=0;}else reset();}
new ResizeObserver(resize).observe(canvas.parentElement);resize();
const quickColors=document.createElement('div');quickColors.className='colors';$('quick').prepend(quickColors);
function renderColors(){quickColors.replaceChildren();const el=$('colors');el.replaceChildren();for(let i=0;i<colors.length;i++){const c=colors[i],b=document.createElement('button');b.className='swatch';b.style.background=c.hex;b.title=c.name;b.setAttribute('aria-label',c.name);b.setAttribute('aria-pressed',String(selected.includes(i)));b.onclick=()=>{selected=[i];renderColors()};el.append(b);const copy=b.cloneNode(true);copy.onclick=b.onclick;quickColors.append(copy);}$('colorCount').textContent=selected.length===1?colors[selected[0]].name:selected.length+' 色混合';}
renderColors();
function setArt(value){if(value===art)return;if(art==='flow'){storedFlow=sand;storedBounds=bounds}art=value;document.querySelectorAll('[data-art]').forEach(b=>{const on=b.dataset.art===art;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});const text={flow:['彩沙流动','彩沙流动','彩沙流动 · 倾斜与摇晃，让颜色相遇','在画面上拖动，或开启手机倾斜控制。'],ball:['钢珠留痕','钢珠留痕','钢珠留痕 · 滚动经过的地方，留下沙面沟痕','按住画布引导钢珠，或轻轻倾斜手机。'],pendulum:['摆锤漏沙','摆锤漏沙','摆锤漏沙 · 拉开漏斗、松手，等待沙线交织','拖动漏斗后松手，或倾斜手机推动摆锤。']}[art];$('artLabel').textContent=text[0];$('artTitle').textContent=text[1];$('caption').textContent=text[2];$('hint').textContent=text[3];$('pendulumControls').hidden=art!=='pendulum';$('colorHint').textContent=art==='flow'?'点色块选单色，选配色可混撒。换色保留画面。':'新颜色从下一道沙痕开始。';
 quickColors.hidden=art!=='flow';$('tools').hidden=art!=='flow';$('speedPanel').hidden=art!=='ball';$('quick').hidden=art==='pendulum';
 reset();if(art==='flow'){sand=storedFlow;if(storedBounds)fitSand(sand,storedBounds);tool(pouring)}
}
tool(true);
document.querySelectorAll('[data-art]').forEach(b=>b.onclick=()=>setArt(b.dataset.art));
$('ocean').onclick=()=>{selected=[0,1,2];renderColors();};$('sunset').onclick=()=>{selected=[0,3,4,5];renderColors();};
function disturb(amount){if(paused)return;rest=0;dirty=true;shake=Math.min(1.5,amount);lastShake=time;for(const p of sand){const a=rand()*Math.PI*2,impulse=amount*(3+rand()*11);
 p.vx+=Math.cos(a)*impulse;p.vy+=Math.sin(a)*impulse;}pend.vx+=(rand()-.5)*amount*200;pend.vy+=(rand()-.5)*amount*200;ball.vx+=(rand()-.5)*amount*12;ball.vy+=(rand()-.5)*amount*12;}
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
 canvas.setPointerCapture(e.pointerId);drag={...p,id:e.pointerId,qty:0};
 if(art==='flow'&&pouring)deposit(p.x,p.y,42);
 if(art==='pendulum')canvas.onpointermove(e);
};
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||paused)return;
 const p=point(e);
 if(art==='flow'&&!pouring){setManual((p.x-drag.x)/95,(p.y-drag.y)/95);return}
 if(art==='flow'){
 const n=Math.min(40,Math.ceil(Math.hypot(p.x-drag.x,p.y-drag.y)/5));
 for(let i=1;i<=n;i++)deposit(drag.x+(p.x-drag.x)*i/n,drag.y+(p.y-drag.y)*i/n,4);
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
function stepFlow(s){
 if(drag&&pouring){drag.qty+=s*7;if(drag.qty>=1){deposit(drag.x,drag.y,Math.floor(drag.qty));drag.qty%=1}}
 const mag=Math.hypot(gx,gy),moving=mag>.085;
 rest=moving?0:rest+s;if(!sand.length||rest>24)return;
 dirty=true;
 const strength=Number($('strength').value),size=grainSize(),cell=size*2.3,grid=new Map();
 const slide=moving?Math.min(8.5,(mag-.085)*11*strength)/mag:0,friction=Math.pow(shake>.32?.83:moving?.69:.38,s);
 for(let i=0;i<sand.length;i++){const p=sand[i];
 p.vx=p.vx*friction+gx*slide*(1-friction);p.vy=p.vy*friction+gy*slide*(1-friction);
 p.x+=p.vx*s;p.y+=p.vy*s;const ix=Math.floor(p.x/cell),iy=Math.floor(p.y/cell),key=ix+iy*65536;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i);}
for(let i=0;i<sand.length;i++){const p=sand[i],ix=Math.floor(p.x/cell),iy=Math.floor(p.y/cell);for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++){const bucket=grid.get(ix+ox+(iy+oy)*65536);if(!bucket)continue;for(const j of bucket){if(j<=i)continue;const q=sand[j];let dx=q.x-p.x,dy=q.y-p.y,dist=Math.hypot(dx,dy);if(dist<size*1.75){if(dist<.001){dx=.01;dy=0;dist=.01;}const push=(size*1.75-dist)*.39,ux=dx/dist,uy=dy/dist;p.x-=ux*push;p.y-=uy*push;q.x+=ux*push;q.y+=uy*push;const relative=(q.vx-p.vx)*ux+(q.vy-p.vy)*uy;if(relative<0){p.vx+=relative*ux*.1;p.vy+=relative*uy*.1;q.vx-=relative*ux*.1;q.vy-=relative*uy*.1;}}}}
if(p.x<bounds.l+size){p.x=bounds.l+size;p.vx=0;}if(p.x>bounds.r-size){p.x=bounds.r-size;p.vx=-0;}if(p.y<bounds.t+size){p.y=bounds.t+size;p.vy=0;}if(p.y>bounds.b-size){p.y=bounds.b-size;p.vy=-0;}}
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
function drawFlow(){
 bed.clear();
 const r=grainSize()*2.1;
 for(const p of sand)bed.dab(p.x,p.y,r,p.c,.32);
 bed.display();
 if(!sand.length){ctx.fillStyle='#875623';ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText(pouring?'选好颜色，按住这里撒沙':'先切换到撒沙，添加喜欢的颜色',w/2,(bounds.t+bounds.b)/2)}
}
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
$('save').onclick=()=>{if(art==='flow'&&!sand.length){$('caption').textContent='请先在画布上撒沙';return}const out=document.createElement('canvas');out.width=Math.round((bounds.r-bounds.l)*dpr);out.height=Math.round((bounds.b-bounds.t)*dpr);draw();const exportCtx=out.getContext('2d');exportCtx.fillStyle=art==='ball'?'#ded1af':'#fffbef';exportCtx.fillRect(0,0,out.width,out.height);exportCtx.drawImage(bed.surface,0,0,out.width,out.height);out.toBlob(blob=>{if(!blob){$('status').textContent='保存失败，请重试。';return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='重力沙画-'+art+'-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);$('status').textContent='作品已导出为 PNG，可在下载中查看。';},'image/png');};
$('help').onclick=()=>$('guide').showModal();$('closeHelp').onclick=()=>$('guide').close();window.addEventListener('orientationchange',()=>{needsCalibrate=true;});window.addEventListener('pagehide',stopTilt);document.addEventListener('visibilitychange',()=>{lastTime=performance.now();if(document.hidden){targetX=targetY=0;drag=null;}});
