'use strict';
// Render the original Android canvas rig at fixed times, including alpha.
// Both native clients use the same filmstrips without embedding a browser.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const dest=path.join(root,'windows/frames');
const side=360, cols=8;
// name, live state, frames, fps, loop start, simulated elapsed seconds
const plans=[
 ['idle','idle',64,12,0,0],['nap','idle',32,8,0,0],['working','running',48,16,0,0],
 ['coffee','running',64,16,0,300],['study','running',48,16,0,900],
 ['hurry','running',48,16,0,1800],['overtime','running',48,16,0,3600],
 ['approval','approval',40,12,0,0],['done','done',72,16,44,0],['failed','failed',32,10,0,0],
 ['offline','offline',24,8,0,0],['remote','running',48,16,0,0],
 ['fish','idle',80,15,0,0],['caught','running',56,16,18,100],
 ['letter','idle',48,12,17,0],['pat','idle',32,16,0,0],['patwork','running',32,16,0,0],
 ['read','idle',40,16,0,0]
];
(async()=>{
 fs.mkdirSync(dest,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1024,height:600}});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=='cloud.test'||!/^\/(index\.html|pet\.(js|css)|pet\/[\w-]+\.png)$/.test(url.pathname))return route.abort();
   return route.fulfill({path:path.join(root,'web',url.pathname)});
  });
  await page.goto('https://cloud.test/index.html');
  await page.waitForSelector('body.pet');
  const meta={side,cols,clips:{}};
  for(const [name,state,n,fps,repeat,seconds] of plans){
   const data=await page.evaluate(async({side,cols,name,state,n,fps,seconds})=>{
    const c=document.createElement('canvas'),out=document.createElement('canvas');
    out.width=side*cols;out.height=side*Math.ceil(n/cols);
    const ctx=out.getContext('2d');
    let pet,now=30;
    await new Promise((resolve,reject)=>{
     const noop=()=>{};
     pet=new window.Companion(c,{ready:resolve,fallback:reject,nap:noop,hide:noop,blank:noop,welcome:noop,openMail:noop});
    });
    Object.defineProperty(performance,'now',{configurable:true,value:()=>now*1000});
    c.width=c.height=side;
    const scene=name==='fish'?'fishing':name==='caught'?'caught':'';
    pet.update(state,true,name==='remote',{seconds,scene,mail:name==='letter'?1:0});
    const pat=name==='pat'||name==='patwork';
    if(pat)pet.greet();
    if(name==='read')pet.signed();
    if(name==='nap'){pet.rest=true;pet.restAt=now-4}
    const draw=pet.draw.bind(pet);
    pet.draw=s=>{
     const t=now-30;
     // Distribute blinks between loops and ease the return to the first pose.
     s.blinking=name==='nap'?0:Math.max(0,1-Math.abs(t-(n/fps*.78))/.14);
     if(name==='idle')s.wave=Math.max(0,Math.min(1,(t-.1)*3.5,(1.9-t)*3));
     if(name==='caught')s.shy=true;
     if(name==='read')s.wave=Math.max(0,Math.min(1,(t-.12)*3,(1.9-t)*3));
     if(name==='letter'&&t>1.35)s.offerAge=4;
     draw(s);
    };
    for(let i=0;i<n;i++){
     now=30+i/fps;
     pet.previous=now-1/fps;
     pet.loop();clearTimeout(pet.timer);cancelAnimationFrame(pet.raf);
     ctx.drawImage(c,(i%cols)*side,Math.floor(i/cols)*side);
    }
    pet.enable(false);
    delete performance.now;
    return out.toDataURL('image/webp',.84).split(',')[1];
   },{side,cols,name,state,n,fps,seconds});
   const buf=Buffer.from(data,'base64');
   if(buf.toString('ascii',8,12)!=='WEBP')throw Error('WebP canvas export failed');
   fs.writeFileSync(path.join(dest,name+'.webp'),buf);
   meta.clips[name]={n,fps,repeat};
   console.log(name,n+' frames',Math.round(buf.length/1024)+' KiB');
  }
  fs.writeFileSync(path.join(dest,'atlas.json'),JSON.stringify(meta,null,2)+'\n');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
