// Thickness, pigment and stable grain noise are sampled on a fine sand bed.
function createBed(){
 const surface=document.createElement('canvas'),g=surface.getContext('2d');
 const pigments=colors.map(c=>[1,3,5].map(i=>parseInt(c.hex.slice(i,i+2),16)));
 let W,H,S,depth,noise,paint,frame,lo,hi,top,bottom;
 function clean(){lo=W;hi=0;top=H;bottom=0}
 function init(){
  const w=bounds.r-bounds.l,h=bounds.b-bounds.t;
  S=Math.min(2,Math.sqrt(1050000/(w*h)));
  W=surface.width=Math.ceil(w*S);H=surface.height=Math.ceil(h*S);
  depth=new Float32Array(W*H);paint=new Uint8Array(W*H);noise=new Uint8Array(W*H);
  frame=g.createImageData(W,H);
  let v=4657;
  for(let i=0;i<noise.length;i++){v=(Math.imul(1664525,v)+1013904223)>>>0;noise[i]=v>>>24}
  clear()
 }
 function clear(){
  depth.fill(art==='ball'?.48:0);paint.fill(6);
  lo=top=0;hi=W;bottom=H
 }
 function dab(x,y,r,color,amount,carve=false){
  const X=(x-bounds.l)*S,Y=(y-bounds.t)*S,R=r*S;
  const x0=Math.max(0,Math.floor(X-R)),y0=Math.max(0,Math.floor(Y-R)),x1=Math.min(W,Math.ceil(X+R)),y1=Math.min(H,Math.ceil(Y+R));
  lo=Math.min(lo,x0);hi=Math.max(hi,x1);top=Math.min(top,y0);bottom=Math.max(bottom,y1);
  for(let j=y0;j<y1;j++)for(let k=x0;k<x1;k++){
   const d=((k-X)**2+(j-Y)**2)/(R*R);
   if(d>=1)continue;
   const i=j*W+k,z=noise[i]/255;
   if(carve){
    const u=Math.sqrt(d);
    if(u<.65){
     const groove=.085+.395*(u/.65)**2;
     if(groove<=depth[i]+.005){depth[i]=groove;paint[i]=z<.33?color:6}
    }else if(depth[i]>=.47)depth[i]=Math.max(depth[i],.48+.18*Math.sin((u-.65)*8.976));
   }else{
    const mass=amount*(1-d)**3;
    if(depth[i]===0||rand()*(depth[i]+mass)<mass)paint[i]=color;
    depth[i]=Math.min(1.45,depth[i]+mass)
   }
  }
 }
 function render(){
  if(lo>=hi)return;
  const data=frame.data,ballMode=art==='ball';
  for(let j=top;j<bottom;j++)for(let k=lo;k<hi;k++){
   const i=j*W+k,p=i*4,z=noise[i]/255,m=depth[i];
   data[p+3]=255;
   if(!ballMode&&(!m||m*3.65<z)){data[p]=255;data[p+1]=251;data[p+2]=239;continue}
   const slope=((k?depth[i-1]:m)-(k<W-1?depth[i+1]:m))*.33+((j?depth[i-W]:m)-(j<H-1?depth[i+W]:m))*.18;
   const light=(z-.5)*(ballMode?42:64)+Math.min(18,Math.abs(slope)*75)+slope*(ballMode?560:115)-(z<.05?22:0);
   const c=pigments[paint[i]];
   if(ballMode){
    const relief=(m-.48)*134;
    data[p]=234+relief+light+(c?(c[0]-234)*.58:0);
    data[p+1]=194+relief+light+(c?(c[1]-194)*.58:0);
    data[p+2]=113+relief+light*.85+(c?(c[2]-113)*.58:0)
   }else{
    const absorb=1-Math.exp(-m*5.1),shade=light-26*m;
    data[p]=255+(c[0]-255)*absorb+shade;
    data[p+1]=251+(c[1]-251)*absorb+shade;
    data[p+2]=239+(c[2]-239)*absorb+shade*.8
   }
  }
  g.putImageData(frame,0,0,lo,top,hi-lo,bottom-top);clean()
 }
 function display(){
  render();ctx.drawImage(surface,bounds.l,bounds.t,bounds.r-bounds.l,bounds.b-bounds.t)
 }
 return {init,clear,dab,display,surface}
}
