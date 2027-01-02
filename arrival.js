'use strict';
// Local world coordinates: east, depth toward camera, elevation.
// Project into the film canvas so playback, scrubbing and encoding share one frame.
window.drawArrival=(()=>{
 let layer;
 const ease=n=>{n=Math.min(1,Math.max(0,n));return n*n*(3-2*n);};
 return function drawArrival(target,x,y,q,kind){
  if(q<=0||q>=1)return;
  const airport=kind==='airport';
  const scale=target.canvas.width/720;
  layer??=document.createElement('canvas');
  const size=Math.ceil(720*scale);
  if(layer.width!==size)layer.width=layer.height=size;
  const c=layer.getContext('2d');
  c.setTransform(scale,0,0,scale,360*scale,360*scale);
  c.clearRect(-360,-360,720,720);
  const orbit=ease(q)-.5;
  const yaw=airport?.87-.18*orbit:.54+.48*orbit,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const tilt=(airport?.59:.52)-.16*orbit,st=Math.sin(tilt),ct=Math.cos(tilt);
  function project([a,b,h=0]){
   const z=a*sn+b*cs,k=960/(960-z*ct-h*st);
   return [(a*cs-b*sn)*k,(z*st-h*ct)*k,k];
  }
  function path(points,fill,stroke,width){
   c.beginPath();
   for(let i=0;i<points.length;i++){
    const [u,v]=project(points[i]);
    if(i)c.lineTo(u,v);else c.moveTo(u,v);
   }
   if(fill){c.closePath();c.fillStyle=fill;c.fill();}
   if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  const line=(a,b,color,width=1)=>path([a,b],null,color,width);
  function light(p,r,color,halo=false){
   const [u,v,k]=project(p);
   if(halo){c.shadowBlur=7*scale;c.shadowColor=color;}
   c.fillStyle=color;c.beginPath();c.arc(u,v,k*r,0,Math.PI*2);c.fill();
   if(halo)c.shadowBlur=0;
  }
  function rect(a,b,w,d,h,color){
   path([[a,b,h],[a+w,b,h],[a+w,b+d,h],[a,b+d,h]],color);
  }
  function shade(a,b,colors){
   const [u,v]=project(a),[s,t]=project(b);
   const grad=c.createLinearGradient(u,v,s,t);
   colors.forEach((color,i)=>grad.addColorStop(i/(colors.length-1),color));
   return grad;
  }
  function box(a,b,w,d,h,base=0,colors=['#60829b','#24405a','#c7d3d7']){
   const f=b+d,r=a+w;
   path([[a,f,base],[r,f,base],[r,f,h],[a,f,h]],colors[0]);
   path([[r,f,base],[r,b,base],[r,b,h],[r,f,h]],colors[1]);
   rect(a,b,w,d,h,colors[2]);
  }
  function shadow(a,b,w,d,h){
   const dx=h*.68,dz=-h*.26;
   path([[a,b],[a+dx,b+dz],[a+w+dx,b+dz],[a+w+dx,b+d+dz],[a+w,b+d],[a,b+d]],'#020c1c70');
  }
  function tower([a,b,w,d,H,delay],i){
   const growth=1-(1-ease((q-delay)/.54))**2,h=H*growth;
   if(h<1)return;
   const r=a+w,f=b+d;
   const glass=shade([a,f,h],[r,f,0],i%3===0?['#ffeed2','#c19973','#526375','#293747']:['#bcdbe8','#5492ad','#315272','#152b41']);
   const side=shade([r,b,h],[r,f,0],['#617e93','#213854','#0c1d30']);
   box(a,b,w,d,h,0,[glass,side,'#b5c7cb']);
   for(let j=1;j<6;j++){
    line([a+w*j/6,f,0],[a+w*j/6,f,h],'#102f4d88',.9);
    line([r,b+d*j/6,0],[r,b+d*j/6,h],'#a3d0e141',.75);
   }
   for(let z=4;z<h-1;z+=6){
    line([a,f,z],[r,f,z],'#142838ab',1.35);
    line([r,b,z],[r,f,z],'#041224a6',1.4);
    const j=(z*13+i*7)%17;
    if(j<6)line([a+w*j/6+1,f,z+1.7],[a+w*(j+1)/6-1,f,z+1.7],'#ffe4a5',2);
    if(j>9)line([r,b+d*.18,z+1.7],[r,b+d*.48,z+1.7],'#ffda8d',1.8);
   }
   line([a,f,0],[a,f,h],'#dfedf2aa',1.4);
   line([r,f,0],[r,f,h],'#eaf5f9aa',1.3);
   rect(a+2,b+2,w-4,d-4,h,'#788e99');
   box(a+w*.23,b+d*.24,w*.45,d*.42,h+6*growth,h);
   if(H>135){
    line([a+w*.5,b+d*.5,h],[a+w*.5,b+d*.5,h+25*growth],'#deecf4',1.6);
    light([a+w*.5,b+d*.5,h+25*growth],1.6,'#ff5847',true);
   }
  }
  function city(){
   const blocks=[[-104,-31,34,31,74,.17],[-59,-73,35,37,108,.09],[-15,-73,39,38,146,.05],[35,-65,32,35,92,.16],[77,-39,31,33,68,.18],[-57,-21,32,33,126,.06],[-14,-20,42,39,184,0],[42,-15,32,34,114,.12],[-98,24,35,32,51,.2],[-51,29,33,32,68,.15],[-6,32,36,32,83,.17],[43,31,36,27,48,.23],[90,11,25,27,43,.25]];
   blocks.sort(([a,b],[u,v])=>(a-u)*sn+(b-v)*cs);
   for(const [a,b,w,d,H,delay] of blocks)shadow(a,b,w,d,H*(1-(1-ease((q-delay)/.54))**2));
   for(const [a,b,w,d] of blocks)rect(a-2,b-2,w+4,d+4,0,'#798484b8');
   blocks.forEach(tower);
  }
  function runway(){
   shadow(-45,-235,90,455,12);
   rect(-45,-235,90,455,0,'#68736b');
   rect(-39,-235,78,455,0,'#a3a6a2');
   rect(-36,-235,72,455,0,shade([0,-235],[0,220],['#57616a','#303844','#50545b']));
   for(let b=-220;b<212;b+=19)rect(-.95,b,1.9,10,0,'#fbfaf1');
   for(const s of [-1,1]){
    rect(s*33,-231,1.3,447,0,'#fcfff9');
    for(let i=0;i<5;i++)rect(s*(6+i*5)-1.6,184,3.2,23,0,'white');
    for(const b of [110,-152])rect(s*17-4,b,8,24,0,'#fff');
    for(let b=-224;b<=216;b+=20)light([s*39,b,0],1.35,b>190?'#62ffad':'#ffe3a2',true);
    for(let i=0;i<5;i++)line([s*(5+i),-60],[s*(5+i),122],'#0309113d',1.5);
   }
   // Main wheels touch at 56%. The remaining distance rolls off quadratically.
   const t=Math.min(1,q/.56),roll=Math.max(0,(q-.56)/.44);
   const b=214-175*t-137*roll+54*roll*roll;
   const altitude=92*(1-t)**1.36;
   const pitch=.065*(1-ease(roll/.33));
   const jet=(a,z,h)=>[a,b+z,altitude+9+h-pitch*z];
   const wing=[[0,-17],[71,19],[73,27],[0,8]],tail=[[0,35],[25,50],[25,55],[0,47]];
   const silhouette=([a,z])=>[a+altitude*.48+4,b+z-altitude*.17];
   for(const s of [-1,1])for(const part of [wing,tail])path(part.map(([a,z])=>silhouette([s*a,z])),'#02091180');
   path([[-6,-51],[0,-62],[6,-51],[6,35],[0,54],[-6,35]].map(silhouette),'#02091180');
   function foil(s){
    for(const part of [wing,tail]){
     const points=part.map(([a,z])=>jet(s*a,z,a*.08));
     path(points,shade(points[1],points[3],['#d9e4e8','#92a7bb','#f6fafb']),'#74899b',.75);
     line(points[2],points[3],'#53677d',1.6);
    }
    const w=jet(s*72,23,6);
    line(w,jet(s*74,26,12),'#246492',3);
    light(w,1.7,s>0?'#54ffa8':'#ff4533',true);
    const engine=jet(s*24,-6,-1);
    line(jet(s*24,8,-1),engine,'#36475b',12);
    line(jet(s*24,7,1),jet(s*24,-9,1),'#e3eff6',9);
    light(jet(s*24,8,-1),4,'#172636');
    line(jet(s*8,5,-2),jet(s*8,5,-7),'#758390',2);
    light(jet(s*8,5,-7),2.5,'#101822');
   }
   foil(-1);
   const rings=[[-61,0],[-57,5],[-49,8],[-35,9],[22,9],[38,6],[53,1]];
   // Paint the far half of the fuselage first, then the lit upper surface.
   for(const j of [7,6,8,5,9,4,10,3,11,2,0,1]){
    const angle=j*Math.PI/6;
    const strip=beta=>rings.map(([z,r])=>jet(r*Math.cos(beta),z,r*Math.sin(beta)));
    const lum=Math.round(155+92*Math.sin(angle+.26));
    const color='rgb('+lum+','+(lum+6)+','+(lum+12)+')';
    path([...strip(angle),...strip(angle+Math.PI/6).reverse()],color,color,.65);
   }
   line(jet(6,-53,3),jet(2,-55,5),'#163450',3);
   for(let z=-42;z<26;z+=4)light(jet(8,z,4),.95,'#153755');
   foil(1);
   path([jet(0,50,0),jet(0,57,28),jet(0,49,29),jet(0,24,5)],'#126294');
   line(jet(0,53,23),jet(0,44,13),'#ffce82',2.4);
   if(roll>0&&roll<.48){
    c.save();c.globalAlpha=.48*(1-roll/.48);
    for(const s of [-1,1])for(let i=0;i<6;i++)light([s*(7+i),43+i*3,3+i],3+roll*17,'#ebf3f6');
    c.restore();
   }
  }
  function mountains(){
   const faces=[];
   for(const [x,z,r,H] of [[-65,-20,75,87],[54,-55,79,124],[0,0,96,162],[53,44,54,65]]){
    const h=H*ease(q/.47);
    const vertex=(i,j)=>{
     const a=i*Math.PI/8,f=j/5;
     const ridge=1+.17*Math.sin(7*a)+.08*Math.cos(3*a+j);
     return [x+r*f*ridge*Math.cos(a)-12*(1-f),z+r*f*ridge*Math.sin(a),h*(1-f)*(1+.11*Math.sin(a*5)*f)];
    };
    for(let i=0;i<16;i++)for(let j=0;j<5;j++){
     const a=vertex(i,j),b=vertex(i+1,j),d=vertex(i,j+1),e=vertex(i+1,j+1);
     for(const tri of [[a,b,d],[b,e,d]]){
      const k=tri.reduce((n,[u,v,w])=>n+(u*sn+v*cs)*ct+w*st,0);
      const snow=j===0||j===1&&i%3===0;
      const L=35+15*Math.sin(i*Math.PI/8-.7)+6*Math.sin(k*.13);
      const color=snow?'hsl(207,31%,'+(L+46)+'%)':'hsl('+(214-j*12)+',24%,'+(L-j*2)+'%)';
      faces.push({tri,k,color});
     }
    }
   }
   faces.sort((a,b)=>a.k-b.k);
   for(const {tri,color} of faces)path(tri,color,color,.85);
  }
  function beach(){
   const rise=ease(q/.4);
   for(const [radius,h,color] of [[107,0,'#25bac89e'],[90,1,'#88e5dc'],[80,2,'#f6eed2'],[69,4,'#e6c384']]){
    path(Array.from({length:48},(_,i)=>{
     const a=i*Math.PI/24,r=radius+4*Math.sin(3*a+q);
     return [Math.cos(a)*r,Math.sin(a)*r*.72,h];
    }),color);
   }
   for(const [x,z,H,s] of [[-23,-8,116,-1],[16,3,83,1]]){
    shadow(x,z,6,5,95*rise);
    const trunk=t=>[x+s*21*t*t,z,4+H*t*rise];
    for(let i=0;i<20;i++){
     line(trunk(i/20),trunk((i+1)/20),'#62402c',8-i*.17);
     line(trunk(i/20),trunk((i+.84)/20),'#ae8051',5-i*.14);
    }
    const [u,v,w]=trunk(1);
    for(let i=0;i<13;i++){
     const a=i*2.4+.09*Math.sin(q*5+i),r=(38+12*Math.sin(3*i))*rise;
     const leaf=(t,side)=>[u+r*t*Math.cos(a)-side*Math.sin(a),v+r*t*Math.sin(a)+side*Math.cos(a),w+r*(1.22*t-1.6*t*t+.4*t*Math.cos(i))];
     for(let j=0;j<15;j++){
      const t=j/15,width=7*Math.sin(t*Math.PI)*rise;
      for(const sign of [-1,1])path([leaf(t,0),leaf(t+.12,width*sign),leaf(t+.10,0)],sign>0?'#307244':'#6aa341');
     }
     line(leaf(0,0),leaf(.39,0),'#b1be63',1);
    }
   }
  }
  function house(){
   const h=64*ease(q/.41);
   shadow(-55,-36,110,72,h);
   box(-55,-36,110,72,h,0,['#ebdbc1','#9f998b','#704231']);
   for(const x of [-44,-10,22]){
    const z=x===-10?0:h*.34;
    path([[x,36,z],[x+20,36,z],[x+20,36,h*.78],[x,36,h*.78]],x===-10?'#54463e':'#ffdb91','#594738',2);
    line([x+10,36,z],[x+10,36,h*.78],'#594738',1.5);
   }
   path([[55,-36,h],[55,0,h*1.55],[55,36,h]],'#d9c2a0');
   path([[-61,0,h*1.55],[61,0,h*1.55],[61,43,h*.94],[-61,43,h*.94]],'#a7472b');
   for(let i=-60;i<61;i+=5)line([i,0,h*1.55],[i,43,h*.94],'#de7856',1.6);
  }
  // Project ripples and rising sparks through the same camera as the landmark.
  function landingLights(){
   const radius=airport?214:143;
   c.save();
   for(const delay of [0,.14]){
    const t=(q-delay)/.72;
    if(t<=0||t>=1)continue;
    const r=radius*(.22+1.1*(1-(1-t)**3));
    c.globalAlpha=(1-t)**1.4;
    const ring=Array.from({length:81},(_,i)=>[r*Math.cos(i*Math.PI/40),r*Math.sin(i*Math.PI/40)]);
    path(ring,delay?null:'#74eaff30',delay?'#abefff':'#ffe6a8',4-3*t);
   }
   for(let i=0;i<36;i++){
    const t=(q-i%7*.036)/.73;
    if(t<=0||t>=1)continue;
    const a=i*2.39996,r=radius*(.62+.55*ease(t)+.08*Math.sin(i));
    const x=r*Math.cos(a),z=r*Math.sin(a),h=t*(54+i%6*22);
    c.globalAlpha=Math.sin(Math.PI*t);
    const color=i%3?'#ffdc8d':'#bcfaff';
    line([x,z,h],[x,z,h-9*t],color+'88',1.5);
    light([x,z,h],1.2+i%3*.6,color);
   }
   c.restore();
  }
  landingLights();
  if(airport)runway();
  else if(kind==='mountain')mountains();
  else if(kind==='beach')beach();
  else if(kind==='home')house();
  else city();
  target.save();target.globalAlpha*=ease(q/.13)*ease((1-q)/.15);
  target.drawImage(layer,x-360,y-360,720,720);target.restore();
 };
})();
