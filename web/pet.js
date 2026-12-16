/* Little Cloud. The body, paws, keycaps and tokens are original Cycles renders.
 * Drawing space is a square of 420 units. All interaction is local to this canvas. */
(function(){
'use strict';
const TAU=Math.PI*2, {sin,cos,abs,min,max,pow,exp}=Math;
const limit=(x,l=0,h=1)=>max(l,min(h,x));
const clock=()=>performance.now()/1000;
const frac=x=>x-Math.floor(x);
const seconds=(x,T,phase=0)=>sin(TAU*x/T+phase);
const hash=n=>frac(sin(n*127.1+43.5)*13881.708);
const swatches={idle:'122,130,255',running:'255,188,27',approval:'255,69,65',done:'35,234,155',offline:'160,170,193',remote:'179,117,255'};
const native=()=>window.PixelLight;
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const tr=(t,s,d)=>limit((t-s)/d);
function fade(t,a,b,c,d){return tr(t,a,b-a)*(1-tr(t,c,d-c))}
function oval(c,x,y,rx,ry,color,angle=0){
 c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.fillStyle=color;c.fill();
}
function line(c,col,width,...pts){
 c.beginPath();c.strokeStyle=col;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.moveTo(pts[0],pts[1]);
 if(pts.length===6)c.quadraticCurveTo(pts[2],pts[3],pts[4],pts[5]);
 else if(pts.length===8)c.bezierCurveTo(pts[2],pts[3],pts[4],pts[5],pts[6],pts[7]);
 else c.lineTo(pts[2],pts[3]);c.stroke();
}
function glow(c,x,y,rx,ry,color,amount){
 if(!(rx>0&&ry>0&&amount>0))return;
 c.save();c.translate(x,y);c.scale(rx,ry);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,'rgba('+color+','+amount+')');
 g.addColorStop(.55,'rgba('+color+','+amount*.48+')');
 g.addColorStop(1,'rgba('+color+',0)');
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function sparkle(c,x,y,r,color,angle){
 if(r<.5)return;
 c.save();c.translate(x,y);c.rotate(angle||0);c.scale(r,r);c.fillStyle=color;c.beginPath();c.moveTo(0,-1.19);
 c.bezierCurveTo(.13,-.38,.34,-.16,1,0);c.bezierCurveTo(.32,.14,.14,.3,0,1.19);
 c.bezierCurveTo(-.14,.3,-.32,.14,-1,0);c.bezierCurveTo(-.34,-.16,-.13,-.38,0,-1.19);c.fill();c.restore();
}
function heart(c,x,y,r,a){
 c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);c.beginPath();c.moveTo(0,.91);
 c.bezierCurveTo(-2,-.28,-.52,-1.39,0,-.55);c.bezierCurveTo(.52,-1.39,2,-.28,0,.91);
 const paint=c.createLinearGradient(0,-1,0,1);paint.addColorStop(0,'#ffabc4');paint.addColorStop(.54,'#ff507e');paint.addColorStop(1,'#ee2e66');
 c.fillStyle=paint;c.fill();oval(c,-.46,-.42,.16,.087,'#ffebf2',-.55);c.restore();
}
function bitmap(c,img,x,y,w,h,a=0,flip=false){
 if(!img||!img.naturalWidth)return;
 c.save();c.translate(x,y);if(a)c.rotate(a);if(flip)c.scale(-1,1);
 c.drawImage(img,-w/2,-h/2,w,h);c.restore();
}
function eye(c,x,y,open,gx,gy,rx,ry){
 c.save();c.translate(x,y);c.scale(1,max(.06,open));
 const g=c.createLinearGradient(0,-ry,0,ry);
 g.addColorStop(0,'#343047');g.addColorStop(.4,'#131022');g.addColorStop(.78,'#171426');g.addColorStop(1,'#332c43');
 oval(c,0,1.7,rx+.5,ry,'rgba(255,255,255,.19)');
 oval(c,0,0,rx,ry,g);
 oval(c,gx*.75,gy*.6-1,rx*.82,ry*.82,'#0c0a18');
 if(open>.32){
  oval(c,-rx*.30+gx,-ry*.40+gy,rx*.267,rx*.30,'#fff',.36);
  oval(c,rx*.33+gx,ry*.26+gy,rx*.105,rx*.103,'rgba(244,243,255,.76)');
  line(c,'rgba(186,173,245,.39)',1.5,-rx*.5,ry*.71,0,ry*.98,rx*.47,ry*.71);
 }
 c.restore();
}
function smile(c,x,y,size,tongue){
 c.save();c.translate(x,y);c.scale(size,size);
 const ink='#221528';
 if(tongue){
   c.beginPath();c.moveTo(-21,0);c.bezierCurveTo(-24,-8,-11,-1,0,-1);c.bezierCurveTo(11,-1,24,-8,21,0);
   c.bezierCurveTo(18,32,-18,32,-21,0);c.closePath();c.fillStyle=ink;c.fill();
   c.clip();oval(c,0,23,18,12,'#ff87a5');oval(c,-4,17,6,2,'#ffb4c3',-.18);
 }else line(c,ink,6.4,-18,0,-10,17,10,17,18,0);
 c.restore();
}
function face(c,s){
 const {t,working,asking,happy,quiet,nap,affection,delight,lookX,lookY,blinking}=s;
 const ink='#1a1526';
 c.save();
 c.translate(lookX*(s.follow?16:9),lookY*(s.follow?11:6)+(working?7:0)+nap*8);
 const blush=asking?'255,196,163':working&&!s.remote?'255,102,55':happy?'255,143,125':'255,128,177';
 for(const side of [-1,1]){
    const x=side*84,y=24;
    if(!quiet){
      glow(c,x,y,29+4*affection,14,blush,.66+.24*affection);
      oval(c,x,y,13,5.9,'rgba('+blush+','+(.60+affection*.23)+')',side*-.085);
      oval(c,x-5,y-2,3.8,1.4,'rgba(255,255,255,.42)',-.23);
    }
    const ex=side*55,ey=-6+nap*5;
    if(s.failed){
      eye(c,ex,ey+3,.84,0,-1,18,22);
      line(c,ink,5,ex-side*14,-37,ex-side*4,-35,ex+side*13,-29);
      drop(c,ex+side*12,22+5*sin(3*t),7,-side*.14);
    }else if(nap>.6||quiet){
      line(c,ink,6.3,ex-16,ey,ex-9,ey+11,ex+9,ey+11,ex+16,ey);
    }else if(happy||(delight>.24&&(!s.wink||side===s.wink))){
      line(c,ink,8,ex-17,ey+6,ex-10,ey-15,ex+10,ey-15,ex+17,ey+6);
    }else{
      const open=(1-blinking*.945)*(1-.67*nap);
      eye(c,ex,ey,open,lookX*4.4,lookY*4.2,asking?21:18.5,asking?26.5:24.5);
      if(asking){
        const b=3*seconds(t,2.9);
        line(c,ink,5.4,ex-side*14,-48+b,ex-side*6,-43+b,ex+side*12,-42+b);
      }else if(working&&!s.remote&&s.level<2){
        line(c,'rgba(44,25,18,.85)',4.3,ex-side*11,-41,ex,-46,ex+side*10,-46);
      }
    }
 }
 if(s.glasses){
   for(const side of [-1,1]){
     oval(c,side*55,-5,36,33,'rgba(130,194,251,.115)');
     line(c,'#fff9',3,side*55-25,-19,side*55-16,-27);
   }
   bitmap(c,s.glasses,0,-5,219,93);
 }
 if(s.caught){oval(c,0,28,8,10,ink)}
 else if(s.drink>.7){oval(c,0,25,6,5,ink)}
 else if(quiet){line(c,ink,5,-10,32,0,23,10,32)}
 else if(asking){oval(c,0,28,9.1,10.4+1.5*seconds(t,2.75),ink);oval(c,0,34,4.9,2.3,'#ff92a0')}
 else if(nap>.6){smile(c,0,28,.64,false)}
 else if(happy||delight>.24||s.smiling){smile(c,0,21,1.17,true)}
 else if(s.remote){smile(c,0,21,1.06,false)}
 else if(working){
   line(c,ink,5.4,-14,25,-11,33,-2,33,0,26);
   line(c,ink,5.4,0,26,2,33,11,33,14,25);
 }else smile(c,0,23,1.05,affection>.5);
 c.restore();
}
function confetti(c,t){
 if(t<0||t>3.25)return;
 const inks=['#fff8bf','#93ffda','#ffd85c','#ff83b1','#a29bff'];
 for(let i=0;i<25;i++){
   const a=t-hash(i+9)*.22,life=1.3+hash(i+2)*1.68;
   if(a<0||a>life)continue;
   const side=i%2?1:-1;
   const x=210+side*(93+a*(22+hash(i+5)*40)+9*sin(6*a+i));
   const y=171+hash(i+21)*118-(301+hash(i+32)*206)*a+280*a*a;
   if(x<7||x>412||y<7||y>397) continue;
   const r=4+hash(i+47)*3;
   c.save();c.globalAlpha=limit((life-a)*3)*limit((397-y)*.04);
   c.translate(x,y);c.rotate(6*a+i);c.scale(cos(a*6+i)*.7,1);c.fillStyle=inks[i%inks.length];
   if(i%3===0)oval(c,0,0,r,r,inks[i%inks.length]);else c.fillRect(-r*.55,-r,r*1.10,r*2);
   c.restore();
 }
}
function sleepZ(c,t,amount){
 for(let i=0;i<3;i++){
   const q=frac(t/4.8-i/3);
   const x=289+q*72+4*sin(q*TAU),y=115-88*q;
   c.save();c.globalAlpha=amount*fade(q,0,.15,.74,1);c.translate(x,y);c.scale(.56+.70*q,.56+.70*q);c.rotate(.14*sin(5*q));
   line(c,'#b7c4ff',4.7,-8,-9,8,-9);line(c,'#b7c4ff',4.7,8,-9,-8,9);line(c,'#b7c4ff',4.7,-8,9,8,9);c.restore();
 }
}
// Each prop has its own pose in the 420-unit stage. The rod, line and bobber
// share their end points; the fish jumps up from the water before it lands.
function steam(c,x,y,scale,t){
 c.save();c.translate(x,y);c.scale(scale,scale);
 for(let i=0;i<2;i++){
  const a=frac(t/2.25+i*.5);
  c.save();c.globalAlpha=fade(a,0,.12,.48,1)*.63;
  c.translate(13*i-6,-27*a);
  line(c,'#fff6df',3,0,0,10,-10,-7,-14,1,-25);
  c.restore();
 }
 c.restore();
}
function coffee(c,A,x,y,size,t,rot=0,stir=true,flip=false){
 c.save();c.translate(x,y);c.rotate(rot);if(flip)c.scale(-1,1);
 glow(c,0,8,size*.47,size*.43,'34,14,45',.29);
 bitmap(c,A.coffee,0,0,size,size*.9);
 if(stir)steam(c,-size*.08,-size*.34,size/90,t);
 c.restore();
}
function drop(c,x,y,r,angle){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r);
 const g=c.createLinearGradient(0,-1.5,0,1);
 g.addColorStop(0,'#e4fcff');g.addColorStop(.53,'#5dcfff');g.addColorStop(1,'#2487ff');
 c.beginPath();c.moveTo(-.085,-1.36);c.quadraticCurveTo(.04,-1.62,.18,-1.3);
 c.bezierCurveTo(.49,-.64,.78,-.26,.78,.15);c.bezierCurveTo(.78,1.22,-.82,1.23,-.82,.15);
 c.quadraticCurveTo(-.82,-.29,-.085,-1.36);c.fillStyle=g;c.fill();
 oval(c,-.39,-.09,.15,.27,'#f4fdff',.36);c.restore();
}
function fishing(c,s,A,head,paw,rgb){
 const t=s.t,beat=t%6.4,hop=fade(beat,3.6,4.1,4.15,4.85);
 const buoy=3*sin(t*1.94),y=193+buoy-5*hop,x=143;
 const tx=348+3*sin(t*1.5),ty=93+5*sin(t*2.33)-10*hop;
 const fx=tx+8*sin(t*2.21),fy=334+3*cos(t*2.1)-87*hop;
 glow(c,145,310,153,23,rgb,.31);
 bitmap(c,paw,94,286,63,52,-.23);
 bitmap(c,paw,181,286,63,52,.16);
 bitmap(c,paw,38,y+39,51,59,-.3);
 c.save();c.translate(x,y);c.rotate(-.025+.05*sin(t*1.4));c.scale(.707,.707);
 bitmap(c,head,0,0,351,351);
 bitmap(c,A.pin,-68,-91,66,48,-.235);
 face(c,{...s,lookX:.94,lookY:.69,working:false,delight:hop*.88,smiling:hop>.2});
 c.restore();
 // The fishing rod has a separate grip and a curved flexible tip.
 line(c,'#37202a',14,196,264,238,198);
 line(c,'#e1a569',8,196,264,238,198);
 line(c,'#df8641',7,233,203,280,115,291,85,tx,ty);
 line(c,'#ffda8a',3,232,201,279,113,291,83,tx,ty-1);
 oval(c,tx,ty,5.5,5.5,'#ffae57');
 line(c,'#f2edd7ac',1.65,tx,ty,tx+5,ty+86,fx,fy);
 oval(c,246,215,13,13,'#313042');oval(c,246,215,9,9,'#d6e0ed');oval(c,246,215,5,5,'#7266a9');
 line(c,'#d5d6e3',4,246,215,255,220);oval(c,256,221,4,4,'#292638');
 bitmap(c,paw,218,226+buoy,65,61,.48);
 glow(c,321,342,100,33,'36,165,255',.40);
 for(let i=0;i<3;i++){
  const a=frac(t*.54+i/3);
  c.save();c.globalAlpha=.70*(1-a);
  c.strokeStyle='#66daff';c.lineWidth=2.9-a;c.beginPath();
  c.ellipse(334,339,26+51*a,4+11*a,0,0,TAU);c.stroke();c.restore();
 }
 const d=.22*sin(3*t);
 c.save();c.translate(fx,fy);c.rotate(d);
 oval(c,0,-8,7.2,11.2,'#ff5149');oval(c,0,-4,7.9,6.2,'#fff3d7');
 line(c,'#ff6762',3,0,-16,0,-24);c.restore();
 const leap=fade(beat,3.57,4.22,4.24,5.07);
 const fishX=305+17*sin(t*2.1)+leap*22,fishY=354-82*leap+3*cos(t*2.74);
 c.save();c.globalAlpha=.68+.32*leap;
 bitmap(c,A.fish,fishX,fishY,82,55,-.11+leap*(beat-4.21)*1.87,true);
 c.restore();
 for(let i=0;i<3;i++){
   const q=frac(t*.51+.33*i);
   c.save();c.globalAlpha=fade(q,0,.16,.6,1);
   oval(c,267+i*13+6*sin(t+i),344-48*q,2+2*q,2+2*q,'#97eeff');c.restore();
 }
 sparkle(c,41,99,7+2*sin(t*2),'#fff3a2',0);sparkle(c,58,78,4,'#fff',.3);
}
function placard(c,paw,text,t,since,wave){
 const lift=limit(since*3.8),y=307+sin(t*2.4)*3+(1-lift)*70;
 c.save();c.globalAlpha=lift;c.translate(206,y);
 c.rotate(-.026+.015*sin(t*2.18));
 glow(c,0,17,169,53,'15,3,45',.58);
 const card=(x,y,w,h,r,color)=>{
  c.fillStyle=color;c.beginPath();c.moveTo(x+r,y);
  c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.fill();
 };
 card(-137,-36,274,79,23,'#9d87d2');
 card(-137,-40,274,77,22,'#f4efff');
 c.font='bold 26px sans-serif';c.fillStyle='#3a225e';c.textAlign='center';c.textBaseline='middle';
 c.fillText(text,0,-2,203);
 bitmap(c,paw,-135,-16,54,54,.35);
 const rx=135+wave*(15+10*seconds(t,.64)),ry=11-wave*(178+8*seconds(t,.57));
 bitmap(c,paw,rx,ry,54+wave*13,54+wave*13,-.35+wave*(.75+.3*sin(t*12)));
 if(wave>.85){
   line(c,'#ffe493',4.1,rx+7,ry-43,rx+11,ry-55);
   line(c,'#ffe493',4.1,rx+18,ry-36,rx+29,ry-44);
 }
 c.restore();
}

class Companion{
 constructor(canvas,options){
  this.el=canvas;this.opts=options;this.ctx=canvas.getContext('2d',{alpha:true,desynchronized:false});
  this.art={};this.enabled=true;this.loaded=false;this.state='offline';this.trial=false;this.napping=false;this.remote=false;
  this.entered=this.awake=this.previous=clock();this.lastTap=-400;this.touched=-400;this.affinity=0;
  this.lookX=this.lookY=this.headTilt=0;this.vision=null;this.pressed=false;this.tapCount=0;this.rest=false;this.moved=0;
  this.raf=0;this.timer=0;this.driftDue=0;this.warm=false;
  this.scene='';this.began=clock();this.caughtAt=this.embarrassed=this.opened=this.letterAt=-400;
  this.mail=0;this.reply='';this.replyAt=-400;this.wasFishing=false;
  this.resize();
  window.addEventListener('resize',()=>{this.resize();this.invalidate()});
  document.addEventListener('visibilitychange',()=>{this.previous=clock();this.invalidate()});
  this.controls();
  const names=['pin','token-done','token-approval','keyboard','fish','coffee','letter','glasses'];
  Object.keys(swatches).forEach(k=>names.push('head-'+k,'paw-'+k));
  Promise.all(names.map(name=>new Promise((resolve,reject)=>{
    const img=new Image();this.art[name]=img;
    img.onload=resolve;img.onerror=()=>reject(name);img.src='pet/'+name+'.png';
  }))).then(()=>{this.loaded=true;this.opts.ready();this.invalidate()}).catch(name=>this.opts.fallback(name));
 }
 resize(){
  const side=limit(Math.round(min(window.innerWidth,window.innerHeight)*(window.devicePixelRatio||1)*.94),400,880);
  if(this.el.width!==side){this.el.width=side;this.el.height=side}
 }
 enable(v){
  this.enabled=!!v;if(!v){this.pressed=false;this.vision=null;this.headTilt=0;this.setNap(false)}
  this.invalidate();
 }
 setNap(v){
  if(v===this.napping)return;this.napping=v;this.opts.nap(v);
 }
 update(state,trial,remote=false,extra={}){
  const scene=trial?extra.scene||'':'',now=clock();
  this.began=now-(extra.seconds||0);
  if(this.reply!==extra.reply){this.reply=extra.reply||'';this.replyAt=now}
  const letter=!remote&&(state==='idle'||state==='done')?extra.mail||0:0;
  if(letter!==this.mail){
    if(letter){this.letterAt=now;this.setNap(false);this.rest=false}
    this.mail=letter;
  }
  if(state===this.state&&trial===this.trial&&remote===this.remote&&scene===this.scene)return;
  this.scene=scene;this.caughtAt=scene==='caught'?now:-400;this.wasFishing=false;
  this.embarrassed=this.opened=-400;
  this.remote=remote;
  if(remote){this.vision=null;this.headTilt=0}
  this.state=state;this.trial=trial;this.entered=this.awake=clock();this.rest=false;this.setNap(false);
  this.touched=-400;this.lastTap=-400;this.tapCount=0;this.pressed=false;this.affinity=0;
  this.invalidate();
 }
 setVision(mode){
  if(mode>0&&this.vision&&this.vision.mode===mode)return;
  this.headTilt=0;
  if(mode===0&&!this.trial){this.caughtAt=-400;this.wasFishing=false}
  this.vision=mode>0?{mode,started:clock(),seen:-1,arrived:-100,x:0,y:0,tilt:0,
    smiling:false,positive:0,smileTime:-100,winkTime:-100,winkSide:1}:null;
  this.invalidate();
 }
 observe(x,y,tilt,smile,wink){
  const v=this.vision;
  if(!v||!this.enabled||this.trial||!['idle','running','done'].includes(this.state))return;
  if(x===null){v.positive=0;v.smiling=false;return}
  if(![x,y,tilt,smile,wink].every(Number.isFinite))return;
  const now=clock(),arrival=v.seen<0||now-v.seen>5;
  v.x=limit((x-.5)*3.6,-1,1);v.y=limit((y-.47)*3.1,-1,1);
  v.tilt=v.mode===2?limit(tilt*.67,-.255,.255):0;
  v.seen=now;
  if(arrival){
   v.arrived=now;v.positive=0;v.smiling=false;
   this.awake=now;this.rest=false;this.setNap(false);
   if(this.wasFishing&&!this.mail){this.caughtAt=now;this.wasFishing=false}
   if(this.mail){this.letterAt=now;this.opts.welcome()}
  }
  if(v.mode===2){
   v.positive=smile>.60?min(2,v.positive+1):0;
   if(smile<.36)v.smiling=false;
   if(v.positive===2&&!v.smiling){
    v.smiling=true;
    if(now-v.smileTime>3.6)v.smileTime=now;
   }
   if(abs(wink)===1&&now-v.winkTime>1.8){
    v.winkTime=now;v.winkSide=wink;
   }
  }
 }
 signed(){
  this.opened=this.awake=clock();this.rest=false;this.setNap(false);this.invalidate();
 }
 thumbnail(scene,state){
  const el=document.createElement('canvas');el.width=el.height=144;
  el.setAttribute('aria-hidden','true');
  const ctx=el.getContext('2d'),remote=scene==='desk',failed=state==='failed';
  const level=['','coffee','study','hurry','overtime'].indexOf(scene);
  this.draw.call({art:this.art,el,ctx},{
   t:4.06,elapsed:3.4,color:remote?'remote':failed?'offline':state,working:remote||state==='running',
   asking:false,happy:state==='done',quiet:failed,remote,failed,level,nap:0,affection:0,
   delight:0,wink:0,wave:0,follow:false,smiling:false,tilt:0,blinking:0,lookX:0,lookY:0,
   age:100,still:true,fish:scene==='fishing',caught:scene==='caught',caughtAge:100,shy:false,
   glasses:level>=2?this.art.glasses:null,drink:level===1?.84:0,mail:scene==='letter',
   offerAge:4,opened:100,reply:'',since:0
  });
  return el;
 }
 greet(){
  if(this.remote||!this.enabled||this.pressed||!['idle','running','done'].includes(this.state))return;
  this.opts.hide();this.rest=false;this.setNap(false);
  this.awake=this.touched=this.lastTap=clock();this.tapCount=2;this.affinity=2;
  this.invalidate();
 }
 controls(){
  const c=this.el;
  const coords=e=>{const r=c.getBoundingClientRect();return {x:(e.clientX-r.left)*420/r.width,y:(e.clientY-r.top)*420/r.height}};
  c.addEventListener('contextmenu',e=>e.preventDefault());
  c.addEventListener('click',e=>e.stopPropagation());
  c.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||!this.enabled)return;
    let p=coords(e);
    if(e.isTrusted&&this.mail&&(this.state==='idle'||clock()-this.entered>=1.75)&&p.y>231&&p.y<380&&abs(p.x-210)<121){
      e.preventDefault();this.opts.openMail();return;
    }
    const caught=clock()-this.caughtAt<5.3||this.scene==='caught';
    if(!caught&&Math.pow((p.x-210)/193,2)+Math.pow((p.y-201)/186,2)>1.07){
      this.opts.blank();return;
    }
    e.preventDefault();this.opts.hide();try{c.setPointerCapture(e.pointerId)}catch(_){}
    this.pressed=true;this.finger=p;this.touchStart=this.awake=clock();this.moved=0;
    this.startedAsleep=this.napping;this.rest=false;this.setNap(false);this.invalidate();
  });
  c.addEventListener('pointermove',e=>{
    if(!e.isPrimary||!this.pressed)return;
    let p=coords(e);
    this.moved+=Math.hypot(p.x-this.finger.x,p.y-this.finger.y);this.finger=p;
  });
  c.addEventListener('pointercancel',()=>{this.pressed=false;this.invalidate()});
  c.addEventListener('pointerup',e=>{
    if(!e.isPrimary||!this.pressed)return;
    this.pressed=false;const t=clock();
    let duration=t-this.touchStart;
    if(t-this.caughtAt<5.3||this.wasFishing||this.scene==='caught'){
      if(this.wasFishing){this.caughtAt=t;this.wasFishing=false}
      this.embarrassed=this.awake=t;
    }else if(!this.mail&&!this.remote&&this.state==='idle'&&duration>=1.0&&this.moved<32&&!this.startedAsleep){
      this.rest=true;this.restAt=t;this.touched=-400;this.setNap(true);
    }else{
      this.tapCount=t-this.lastTap<.8?this.tapCount+1:1;
      this.touched=this.awake=this.lastTap=t;this.affinity=this.moved>45||this.tapCount>1||duration>.45?2:1;
      if(this.state==='approval')this.affinity=0;
    }
    if(native()&&native().pat)native().pat();
    this.invalidate();
  });
 }
 invalidate(){
  clearTimeout(this.timer);cancelAnimationFrame(this.raf);
  if(this.enabled&&this.loaded&&!document.hidden)this.raf=requestAnimationFrame(()=>this.loop());
 }
 loop(){
  if(!this.enabled||!this.loaded||document.hidden)return;
  const now=clock(),elapsed=max(0,now-this.entered),idle=now-this.awake;
  const remote=this.remote,color=remote?'remote':swatches[this.state]?this.state:'offline';
  const caughtAge=this.scene==='caught'?(now-this.caughtAt)%5.3:now-this.caughtAt,shy=now-this.embarrassed<2.25;
  const caught=(caughtAge<5.3||shy)&&(color==='running'||color==='idle')&&!this.mail;
  const working=remote||color==='running'||caught,asking=color==='approval',happy=color==='done',quiet=color==='offline';
  const duration=max(0,now-this.began);
  const level=color==='running'&&!caught?duration>=3600?4:duration>=1800?3:duration>=900?2:duration>=300?1:0:0;
  const v=this.vision,tracking=!!(v&&!this.trial&&!asking&&!quiet&&v.seen>=0&&now-v.seen<1.12);
  const away=v&&!tracking?now-max(v.started,v.seen):0;
  const fish=!remote&&!this.mail&&!caught&&(color==='idle'||color==='running')&&(
   this.scene==='fishing'||(!this.trial&&v&&v.seen>=0&&away>=30&&idle>2&&(!this.rest||now-this.restAt>=90))
  );
  this.wasFishing=!!fish;
  const awayNap=!!v&&away>25&&idle>20&&!this.trial;
  const sleepy=color==='idle'&&!this.mail&&!fish&&!caught&&!this.pressed&&(
    (this.rest&&now-this.restAt<90) || awayNap || (!v&&!this.trial&&idle>180 && ((idle-180)%180)<31)
  );
  this.setNap(sleepy);
  // OLED drift relative to the shorter side. Avoid a continuous CSS transform.
  if(now>=this.driftDue) {
    const root=document.documentElement;
    const shift=(value)=>value.toFixed(3)+'vmin';
    const amp=1.32;
    root.style.setProperty('--drift-x',shift(amp*seconds(now,289)));
    root.style.setProperty('--drift-y',shift(amp*seconds(now,411,1.55)));
    this.driftDue=now+6;
  }
  const nap=sleepy?limit((this.rest?now-this.restAt:awayNap?min(away-25,idle-20):(idle-180)%180)*1.55):0;
  const dt=limit(now-this.previous,.005,.11);this.previous=now;
  const still=reduced(),t=still?1.4:now,age=now-this.touched;
  const follow=tracking&&!this.pressed&&age>1.62&&!sleepy;
  const reacts=follow&&!happy;
  const smiling=!!(reacts&&v.smiling);
  const winkBack=reacts&&now-v.winkTime<.72?v.winkSide:0;
  const hello=reacts&&!still?fade(now-v.arrived,0,.2,1.3,1.8):0;
  const joy=reacts?fade(now-v.smileTime,.02,.16,.62,1.28):0;
  const touched=!asking&&!quiet?(this.pressed?limit((now-this.touchStart)*2):fade(age,0,.08,1.05,1.65)):0;
  // Keep both eyes open during a stroke so the gaze follows the finger.
  const affection=max(touched,joy*.8);
  const delight=this.pressed?0:max(touched,joy,winkBack ? .86:0);
  const wink=winkBack||(this.affinity===2&&touched>.28&&!asking&&!quiet?1:0);
  const wave=quiet||asking||happy||nap>0||still||caught||this.mail?0:this.reply?fade(now-this.replyAt,.05,.35,2.2,2.6):working?hello:max(follow?0:fade(elapsed%18,.1,.48,1.68,2.08),touched,hello);
  const gl=fade(t%9.4,2,2.6,3.64,4.2);
  const a=follow?v.x:this.pressed ? limit((this.finger.x-210)/113,-1,1) : working ? .48*sin(t*3.1):gl*(Math.floor(t/9.4)%2?-1:1);
  const b=follow?v.y:this.pressed ? limit((this.finger.y-170)/100,-1,1) : working ? .68+.22*cos(t*2.3):-.15-.18*gl;
  const k=1-exp(-dt*(follow?8:13));
  this.headTilt+=((follow?v.tilt:0)-this.headTilt)*(1-exp(-dt*6.4));
  this.lookX+=(a-this.lookX)*k;this.lookY+=(b-this.lookY)*k;
  let blink=still?0:max(fade(t%5.63,4.68,4.75,4.8,4.92),fade(t%13.04,8.3,8.38,8.43,8.56));
  const pose={t,elapsed,color,remote,working,asking,happy,quiet,nap,affection,delight,wink,wave,follow,smiling,tilt:this.headTilt,blinking:blink,lookX:this.lookX,lookY:this.lookY,age,still};
  Object.assign(pose,{level,fish:!!fish,caught,caughtAge,shy,failed:this.state==='failed'&&!remote,
   glasses:level>=2?this.art.glasses:null,drink:level===1&&!wave&&!still?fade(elapsed%10.8,.15,.98,2.45,3.17):0,
   mail:this.mail,offerAge:now-this.letterAt,opened:now-this.opened,reply:this.reply,since:now-this.replyAt});
  this.draw(pose);
  // Short bursts at touch/celebration time. No perpetual 60 fps animation.
  const active=this.pressed||joy>.01||age<1.8||(happy&&elapsed<2.8)||wave>.01||caughtAge<1.8||pose.opened<2;
  const target=still?2:active?26:nap>.75||quiet?5:remote?12:fish?14:working?18:follow?15:12;
  const fps=this.warm?min(target,8):target;
  this.timer=setTimeout(()=>this.loop(),max(5,1000/fps-1000*(clock()-now)));
 }
 draw(s){
  const c=this.ctx,A=this.art;
  const {t,elapsed,color,working,asking,happy,quiet,nap,affection,wave,lookX,lookY,age,still}=s;
  const head=A['head-'+color],paw=A['paw-'+color],rgb=swatches[color];
  const unit=this.el.width/420;
  c.setTransform(unit,0,0,unit,0,0);c.clearRect(0,0,420,420);
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='low';
  if(s.fish){fishing(c,s,A,head,paw,rgb);return}
  const message=s.mail&&(!happy||elapsed>=1.75);
  const jumps=happy&&!still ? pow(max(0,1-elapsed/2.8),1.55)*abs(sin(elapsed*7.3))*45:0;
  const hop=!asking&&!quiet&&!still&&age<.85?max(0,sin(age*9.3))*exp(-age*3.9)*35:0;
  const buoyancy=(quiet?1.1:working?1.8:4.7)*seconds(t,nap?4:3.85);
  const x=210+lookX*3.8+((!working&&!asking)?seconds(t,6)*2.7:0);
  const y=(working?180:191)+buoyancy+nap*22+quiet*5-jumps-hop+lookY*3+(s.caught?7*max(0,1-s.caughtAge*2):0);
  const rot=s.tilt+(quiet?-.085:working ? .018*seconds(t,3):.031*seconds(t,5.17))+.083*lookX-.093*nap+(.093*wave*seconds(t,1.8))+(asking ? .047*seconds(t,2.6):0);
  const floor=working?364:354;
  glow(c,210,floor+3,170,19,rgb,.23*(1-jumps*.013));
  glow(c,210,floor+2,139,10,rgb,.14);
  // Feet are anchored to the floor except during a leap.
  if(!working){
    for(const side of [-1,1]){
      const fx=x+side*64,fy=319-jumps*.74-hop*.69+3*side*sin(t*1.84);
      glow(c,fx,349,52,9,'0,0,0',.75);
      bitmap(c,paw,fx,fy,82,68,-side*.17+side*jumps*.004);
      glow(c,fx-side*3,fy-19,44,26,'19,9,48',.27);
    }
  }
  // Raised paws behind the cloud. The pin, face and paws have independent poses.
  for(const side of [-1,1]){
    const cheer=happy?1:side===1?wave:0;
    if(working||asking||message||s.failed)continue;
    const ax=x+side*(136+11*cheer+5*sin(t*2.2+side));
    const ay=y+57+nap*12-106*cheer+cheer*11*seconds(t,.61,side)+5*seconds(t,3.01,side);
    bitmap(c,paw,ax,ay,68,81,side*(.54+1.56*cheer)+cheer*.31*seconds(t,.6));
    if(cheer>.32&&!still){
      c.save();c.globalAlpha=cheer*(.64+.24*seconds(t,.74));
      for(let i=0;i<2;i++){
        const dx=side*(13+i*13),dy=-50+i*7;
        line(c,'rgba('+rgb+',.98)',4.6,ax+dx,ay+dy,ax+dx+side*(4+7*i),ay+dy-13+i*4);
      }
      c.restore();
    }
  }
  c.save();c.translate(x,y);c.rotate(rot);
  const h=s.remote?345*3.96/3.32:working?345:354;
  bitmap(c,head,0,0,h,h);
  glow(c,-68,-81,43,18,'24,13,67',.24);
  bitmap(c,A.pin,-68,-91,66,48,-.235);
  face(c,s);
  if(s.caught){
    const a=s.still?2:s.caughtAge;
    const f=limit(a/.47),v=187*(1-f),z=123*(1-f)-130*f-79*sin(f*Math.PI);
    if(f>.65)glow(c,32,-113,37,11,'39,10,31',.34);
    bitmap(c,A.fish,35+v*.60,z+2*sin(5*t),98,65,.16+.11*sin(8*t)+TAU*f);
    if(s.shy){
      for(const side of [-1,1]){
        glow(c,side*84,30,39,16,'255,67,79',.88);
        for(let j=-1;j<=1;j++)line(c,'#ffcad4',2.1,side*84+j*9-3,33,side*84+j*9+2,26);
      }
    }
  }
  if(s.level>=3||s.caught){
    const n=s.shy?4:s.caught||s.level===4?3:2;
    for(let i=0;i<n;i++){
      const q=frac(t/(s.caught?.97:1.65)+i/n),side=i%2?1:-1;
      const height=-60+(i>1?-21:0)+q*67;
      c.save();c.globalAlpha=s.still?.93:fade(q,0,.13,.68,1);
      drop(c,side*(117+i*3+5*q),height,10.8,-side*.24);c.restore();
    }
    if(s.caughtAge<1.35){
      line(c,'#fff4b5',5.7,-123,-86,-139,-102);
      line(c,'#fff4b5',5.7,-110,-99,-118,-120);
    }
  }
  c.restore();
  if(s.remote){
    c.save();c.translate(361,58+2.5*seconds(t,3.8));c.rotate(.38);
    glow(c,0,-9,38,32,rgb,.25);
    oval(c,0,5,4.3,4.3,'#f0daff');
    for(let i=0;i<2;i++){
      const r=14+i*11;
      c.globalAlpha=.77+.23*seconds(t,2.45,-i*.87);
      c.beginPath();c.arc(0,6,r,-2.34,-.802);
      c.strokeStyle='#dac0ff';c.lineCap='round';c.lineWidth=5.4;c.stroke();
    }
    c.restore();
  }
  if(working){
    const typing=!s.reply&&(s.caught||s.level>=3||(t%6.7)<5.78);
    const tempo=s.caught?17.9:s.level>=3?14.7:10.6;
    let pulse=still?0:abs(sin(t*tempo));
    const ky=322+(typing?pulse*.65:0);
    glow(c,210,ky+20,160,32,'1,2,9',.82);
    bitmap(c,A.keyboard,210,ky,313,114);
    if(s.level===4){
      for(const side of [-1,1]){
        const stack=side===1?3:2;
        for(let i=stack-1;i>=0;i--){
          const xx=210+side*(154+i*3),yy=341-i*38;
          coffee(c,A,xx,yy,78,t,.10*side*(i%2?-1:1),i===stack-1,side<0);
        }
      }
    }else if(s.level>=2)coffee(c,A,359,324,92,t,.05,true);
    for(const side of [-1,1]){
      if(s.reply)continue;
      if(side===1&&s.level===1&&wave<.01){
        const up=s.drink,mx=342-125*up,my=304-59*up+2*sin(1.7*t);
        coffee(c,A,mx,my,102,t,-.045-.34*up,up<.55);
        bitmap(c,paw,mx+35-4*up,my-6,58,61,.07-.26*up);
        continue;
      }
      const stroke=typing?pow(max(0,side*sin(t*tempo)),1.45):0;
      // One paw greets a returning visitor while the other keeps typing.
      const raised=side===1?wave:0;
      const reach=(1-raised)*side*(67+13*seconds(t,3.1,side*.87))+raised*(142+12*seconds(t,.60));
      const ly=(1-raised)*(253+stroke*23+3*seconds(t,1.74,side)-17*affection)+raised*(137+8*seconds(t,.53));
      glow(c,210+reach,296,39,11,'24,15,41',(.22+stroke*.27)*(1-raised));
      bitmap(c,paw,210+reach,ly,72+stroke*2.8,70-stroke*3.4,-side*.15+stroke*.14+raised*(.53+.27*seconds(t,.6)));
      if(raised>.7){
         c.save();c.globalAlpha=(raised-.7)*2.5;
         line(c,'#ffdf7e',4.3,220+reach,ly-43,225+reach,ly-57);
         line(c,'#ffdf7e',4.3,233+reach,ly-36,243+reach,ly-45);c.restore();
      }
      if(stroke>.7&&raised<.01){
        const fx=210+reach+side*34;
        c.save();c.globalAlpha=(stroke-.7)*2.4;
        line(c,s.remote?'#e7d4ff':'#ffedac',3.4,fx,276,fx+side*6,266);
        c.restore();
      }
    }
    glow(c,91,ky+36,10,9,'101,255,190',.6+.28*sin(t*4));
    if(s.reply)placard(c,paw,s.reply,t,s.since,wave);
  }
  if(s.failed){
    const ky=297+2.8*sin(t*2.89);
    bitmap(c,A.keyboard,210,ky,269,98,.081);
    for(const side of [-1,1])bitmap(c,paw,210+side*90,ky-12+7*side,72,67,-side*.28);
  }
  if(happy&&!still&&elapsed<1.7){
    const arc=limit(elapsed/1.7),ky=322-84*4*arc*(1-arc)+110*arc;
    c.save();c.globalAlpha=limit((1.68-elapsed)/.43);
    bitmap(c,A.keyboard,210,ky,259,94,.035+arc*.33);
    c.restore();
  }
  if(message||s.opened<.62){
    const offer=still?0:fade(s.offerAge,0,.23,1.06,1.54);
    const opened=s.opened<.62?s.opened/.62:0;
    const my=311-8*offer+3*sin(t*2.8)-71*opened;
    const scale=(1+.13*offer)*(1-opened*.60);
    c.save();c.globalAlpha=1-opened;glow(c,210,my+8,109,61,'0,46,37',.26);
    bitmap(c,A.letter,210,my,183*scale,126*scale,.04*sin(t*2.6)+.16*opened);
    if(message){
      for(const side of [-1,1]){
        bitmap(c,paw,210+side*(83+offer*7),my+3+4*side*sin(t*2.6),58,61,-side*.38);
      }
      sparkle(c,313,my-54,8+3*sin(3.5*t),'#a9ffcf',.12);
      sparkle(c,107,my-40,6+3*cos(3*t),'#fff4b6',.26);
    }
    c.restore();
  }
  if(asking){
    for(const side of [-1,1]){
      const hx=x+side*(83-6*seconds(t,2.68)),hy=y+68+seconds(t,2.68)*6;
      glow(c,hx,hy+15,43,35,'78,10,18',.32);
      bitmap(c,paw,hx,hy,71,77,side*.29);
    }
  }
  if(asking||happy&&!message){
    const q=asking?1+.057*seconds(t,2.42):1+.10*exp(-elapsed*2)*sin(elapsed*11);
    const tx=327,ty=(asking?78:71)+4*seconds(t,2.73)-jumps*.38;
    glow(c,tx-2,ty+7,48,43,'26,11,48',.23);
    bitmap(c,A['token-'+color],tx,ty,91*q,91*q,(asking ? .18:.14)+.074*seconds(t,3));
  }
  if(happy&&!still)confetti(c,elapsed);
  if(s.opened<3&&!still)confetti(c,s.opened);
  if(happy||(!quiet&&!working&&!asking&&nap<.2)){
    const glows=happy?[[59,83,14],[86,57,6],[359,243,10],[51,295,7]]:[[365,97,10],[349,75,4],[55,294,6]];
    glows.forEach(([px,py,size],i)=>sparkle(c,px,py+2*cos(t*2+i),size*(.7+.3*sin(t*2+i*2)),happy?'#fff2a0':'#e2ddff',.12*seconds(t,4.3,i)));
  }
  if(nap>.28)sleepZ(c,t,nap);
  const smileAge=s.follow&&this.vision?clock()-this.vision.smileTime:100;
  if(!asking&&!quiet&&!still&&(this.pressed?this.moved>20:min(age,smileAge)<1.7)){
    const strokeTime=this.pressed?(t-this.touchStart):min(age,smileAge);
    const n=this.affinity>1||this.pressed?5:3;
    for(let i=0;i<n;i++){
      const q=(strokeTime-.11*i)/1.12;
      if(q<=0||q>=1)continue;
      const sign=i%2===0?1:-1;
      const hx=210+sign*(65+49*q+18*cos(q*6+i));
      const hy=115-(80+17*(i%3))*q;
      c.save();c.globalAlpha=fade(q,0,.12,.64,1);heart(c,hx,hy,10+5*sin(q*3.14),sign*(.2+.23*sin(t*4)));c.restore();
    }
  }
 }
}
window.Companion=Companion;
})();
