'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const dir='.build/share/qa';fs.mkdirSync(dir,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:393,height:786},isMobile:true,hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   window.PixelLight={dim(){},compactLoad:()=>false,setCompactLoad(on){window.folding=on},knock(){},vision(){},petMode:()=>true};
  });
  await p.goto(pathToFileURL(path.resolve('web/index.html')).href);
  await p.waitForSelector('body.pet');
  const status=(s,mail=0)=>p.evaluate(([s,n])=>window.pixelStatus(s,n,0),[s,mail]);
  const host=p.locator('#hostLoad');
  const shown=()=>host.isVisible();
  await status({state:'running'});assert(!await shown());
  for(const cpu of [101,-1,1.5,99999,'56','<img>']){
   await status({state:'idle',cpu});assert(!await shown());
  }
  await status({state:'idle',cpu:0});assert(await shown());
  assert.equal(await p.locator('#cpuLoad strong').textContent(),'0%');
  assert.equal(await p.locator('#ramLoad strong').textContent(),'—');
  await host.tap();assert(await p.evaluate(()=>window.folding));
  assert(!await p.locator('#cpuLoad').isVisible());assert(!await p.locator('#panel').isVisible());
  await host.tap();assert(!await p.evaluate(()=>window.folding));
  let layouts=0;
  for(const [width,height] of [[393,786],[786,393],[320,640],[640,320],[360,700],[915,412],[520,300],[390,620],[1024,768],[540,540]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   for(const pet of [true,false]){
    if(!pet)await p.evaluate(()=>document.getElementById('mode').click());
    for(const [state,mail] of [['idle',0],['idle',8],['running',0],['approval',0],['done',0],['done',3],['unknown',0],['interrupted',0],['failed',0]]){
     await status({state,cpu:100,ram:100,count:2,seconds:3999},mail);
     assert(await shown());
     const issues=await p.evaluate(()=>{
      const items=[...document.querySelectorAll('#title,#hostLoad,#cpuLoad,#ramLoad,#mail,.brand,#detail')].filter(x=>x.offsetWidth>0&&x.offsetHeight>0);
      const bad=[];
      for(const a of items){
       const r=a.getBoundingClientRect();
       if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||a.scrollWidth>a.clientWidth+2)bad.push([a.id||a.className,r.toJSON(),a.scrollWidth]);
       for(const b of items){
        if(a===b||a.contains(b)||b.contains(a))continue;
        const s=b.getBoundingClientRect();
        if(Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1&&Math.min(r.right,s.right)-Math.max(r.left,s.left)>1)bad.push([a.id||a.className,b.id||b.className]);
       }
      }
      return bad;
     });
     if(issues.length)errors.push({state,pet,width,height,mail,issues});
     layouts++;
    }
    if(!pet)await p.evaluate(()=>document.getElementById('mode').click());
   }
   if(width===393||width===786){
    await status({state:'running',cpu:37,ram:74,count:1,seconds:322});
    await p.waitForTimeout(950);
    await p.screenshot({path:dir+'/host-'+width+'.png'});
   }
  }
  await status({state:'running',board:'office',cpu:99,ram:99});assert(!await shown());
  await status({state:'offline',cpu:80,ram:45});assert(!await shown());
  await status({state:'idle',cpu:63,ram:89});assert(await shown());
  await p.evaluate(()=>document.querySelector('#demo').click());assert(!await shown());
  await status({state:'approval',cpu:0,ram:100});assert(await shown());
  await status({state:'idle',cpu:30,ram:21});await host.waitFor({state:'hidden',timeout:8500});
  if(errors.length){console.log(errors.length,JSON.stringify(errors.slice(0,6)));process.exitCode=1}
  else console.log(layouts,'host meter layouts. Old client, zero, invalid, privacy, fold, demo, override and stale link passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
