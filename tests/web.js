'use strict';
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('url');
const path=require('path');
const assert=require('assert').strict;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try {
 const p=await b.newPage({viewport:{width:393,height:786},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:"reduce"});
 const jsErrors=[],requests=[];p.on('pageerror',e=>jsErrors.push(String(e)));p.on('request',req=>{if(!req.url().startsWith('file:'))requests.push(req.url())});
 await p.addInitScript(()=>{window.pats=0;window.savedMode=true;
 window.PixelLight={
   dim:d=>{window.testDim=d},pat:()=>{window.pats++},
   petMode:()=>window.savedMode,setPetMode:b=>window.savedMode=b,
   sleepy:b=>window.sensorNap=b
 }});
 await p.clock.install();await p.goto(pathToFileURL(path.resolve('web/index.html')).href);
 await p.waitForSelector('body.pet');
 const panel=()=>p.locator('#title').tap();
 const checkPet=()=>p.locator('#pet').isVisible();
 const send=(state, count=1,seconds=62, link='USB')=>p.evaluate(m=>window.pixelStatus(m),{state,count,seconds,link});
 const label=()=>p.locator('#title').textContent();
 let cases=0;
 for (let style of ['pet','classic']) {
 assert.equal(await checkPet(),style==='pet');
 for(const [w,h] of [[393,786],[786,393],[320,640],[640,320],[1080,2160],[2160,1080]]){
  await p.setViewportSize({width:w,height:h});
  await p.evaluate(()=>window.dispatchEvent(new Event('resize')));
  for(const [state,title] of Object.entries({idle:'Codex',running:'进行中',approval:'待审批',done:'已完成',failed:'任务出错',interrupted:'已中断',unknown:'状态不可用',offline:'等待连接'})){
    await send(state,3,7791);
    assert.equal(await label(),title);
    const results=await p.evaluate(()=>Array.from(document.querySelectorAll('#title,#detail,#stage,#display .brand')).map(e=>{
      const r=e.getBoundingClientRect();
      // The glow deliberately extends outside #stage. The icon's own bounds must fit.
      return {id:e.id||e.className,rect:[r.left,r.top,r.right,r.bottom,e.scrollWidth,e.clientWidth],valid:r.width===0||r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&(e.id==='stage'||e.scrollWidth<=e.clientWidth+2)};
    }).filter(x=>!x.valid));
    assert(!results.length,JSON.stringify({w,h,state,results}));
    cases++;
  }
 }
 await p.setViewportSize({width:393,height:786});
 await panel();await p.locator('#mode').tap();
 assert.equal(await p.evaluate(()=>window.savedMode),style==='classic');
 }
 assert(await checkPet());
 await send('idle');
 assert.match(await p.locator('#detail').textContent(),/^\d\d:\d\d$/);
 await p.locator('#pet').tap();await p.clock.runFor(350);
 assert.equal(await p.evaluate(()=>window.pats),1);
 assert(!(await p.locator('#panel').isVisible()));
 const hold=async()=>{
  const r=await p.locator('#pet').boundingBox();
  await p.mouse.move(r.x+r.width*.5,r.y+r.height*.47);
  await p.mouse.down();await p.clock.runFor(1150);await p.mouse.up();
  await p.clock.runFor(550);
 };
 await hold();
 assert(await p.evaluate(()=>window.sensorNap&&document.body.classList.contains('nap')));
 await p.locator('#pet').tap();
 assert(await p.evaluate(()=>!window.sensorNap&&!document.body.classList.contains('nap')));
 await send('idle');await hold();await p.evaluate(()=>window.petCloud());
 assert(await p.evaluate(()=>!window.sensorNap&&window.pats===4));
 await send('idle');await hold();await send('running');
 assert(await p.evaluate(()=>!window.sensorNap));
 await hold();assert(await p.evaluate(()=>!window.sensorNap));
 await send('idle');
 await p.evaluate(()=>{window.heartbeat=setInterval(()=>window.pixelStatus({state:'idle'}),1000)});
 await p.clock.runFor(181500);
 assert(await p.evaluate(()=>window.sensorNap));
 await p.clock.runFor(31000);assert(await p.evaluate(()=>!window.sensorNap));
 await p.evaluate(()=>clearInterval(window.heartbeat));
 await send('approval');await hold();assert.equal(await label(),'待审批');
 assert(await p.evaluate(()=>!window.sensorNap));

 await send('running',1,3661);assert.equal(await p.locator('#detail').textContent(),'01:01:01');
 await p.evaluate(()=>{window.pixelBattery(79,295,1);window.pixelBattery(80,296,1)});
 assert(await p.locator('#batteryNote').isVisible());
 await p.evaluate(()=>window.pixelBattery(80,295,0));
 assert(!(await p.locator('#batteryNote').isVisible()));
 await panel();await p.locator('#dim').tap();assert(await p.evaluate(()=>window.testDim===true));
 await panel();await p.locator('#demo').tap();assert.equal(await label(),'Codex');
 assert(await p.locator('#badge').isVisible());await p.clock.runFor(2700);assert.equal(await label(),'进行中');
 // A heartbeat may not reset the unrelated timer in the 9.6-second trial.
 await p.clock.runFor(1020);await send('running',3,240);
 await p.clock.runFor(340);assert.equal(await p.locator('#detail').textContent(),'01:23');
 await send('approval');assert.equal(await label(),'待审批');assert(!(await p.locator('#badge').isVisible()));
 await p.evaluate(()=>window.petCloud());assert.equal(await label(),'待审批');
 assert(await p.locator('#demo').isDisabled());await send('done');assert.equal(await label(),'已完成');
 await p.clock.runFor(6500);assert.equal(await label(),'等待连接');
 await send('idle');assert.equal(await label(),'Codex');await send('nonexistent');assert.equal(await label(),'Codex');
 // Measure drawing frequency using simulated readings in this page only.
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.evaluate(()=>{
  const c=document.querySelector('#pet').getContext('2d');
  const original=c.clearRect.bind(c);
  window.framesDrawn=0;c.clearRect=(...args)=>{window.framesDrawn++;original(...args)};
 });
 async function rate(t){
  await send('running',1,60);
  await p.evaluate(t=>window.pixelBattery(90,t,1),t);
  await p.clock.runFor(300);
  await p.evaluate(()=>window.framesDrawn=0);
  await p.clock.runFor(1500);
  return p.evaluate(()=>window.framesDrawn);
 }
 const normal=await rate(379),hot=await rate(380),cooled=await rate(360);
 assert(normal>21&&hot<17&&hot>=8&&cooled>21,JSON.stringify({normal,hot,cooled}));
 await p.evaluate(()=>window.pixelBattery(99,300,1));
 assert(!await p.locator('#batteryNote').isVisible());
 // A missing texture must leave the simple lamp and live alerts operational.
 await p.route('**/pet/keyboard.png',route=>route.abort());
 await p.reload();await send('approval');assert.equal(await label(),'待审批');
 assert(!await checkPet());assert(await p.locator('#blob').isVisible());
 assert(!await p.locator('#mode').isVisible());
 assert.deepEqual(jsErrors,[]);assert.deepEqual(requests,[]);
 console.log(cases,'layouts passed. Pet, fallback, pat, manual/automatic sleep, wake, alerts and style switch passed. Timer, battery threshold, thermal throttle, brightness, trial controls, approval override, stale link and recovery passed.');
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
