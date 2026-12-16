'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const {pathToFileURL}=require('url'),path=require('path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:786,height:393},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errs=[],remote=[];
  p.on('pageerror',e=>errs.push(String(e)));
  p.on('request',r=>{if(!r.url().startsWith('file:'))remote.push(r.url())});
  await p.clock.install();
  await p.addInitScript(()=>{
   window.choices=[];
   window.PixelLight={dim:()=>{},vision:n=>{
    window.choices.push(n);
    if(n>0)window.pixelVision(-1,'');
    window.pixelVision(n,'');
   }};
  });
  await p.goto(pathToFileURL(path.resolve('web/index.html')).href);
  await p.waitForSelector('body.pet');
  await p.evaluate(()=>{
   const draw=window.Companion.prototype.draw;
   window.Companion.prototype.draw=function(s){window.pose=s;return draw.call(this,s)};
  });
  const send=state=>p.evaluate(state=>window.pixelStatus({state,count:1,seconds:280,link:'Wi-Fi',battery:'88,301,1'}),state);
  const face=(x,y=.45,t=0,s=0,w=0)=>p.evaluate(a=>window.pixelFace(...a),[x,y,t,s,w]);
  const pose=()=>p.evaluate(()=>window.pose);
  const choices=()=>p.evaluate(()=>window.choices);
  const tap=id=>p.locator('#'+id).tap();
  const show=async()=>{await tap('title');await tap('vision')};
  const visible=id=>p.locator('#'+id).isVisible();
  await send('running');
  assert.deepEqual(await choices(),[]);
  await p.evaluate(()=>window.petCloud());await p.clock.runFor(2100);
  assert.deepEqual(await choices(),[]);
  for(const [w,h] of [[786,393],[393,786],[320,640],[640,320],[915,412],[360,740]]){
   await p.setViewportSize({width:w,height:h});await send('running');
   await tap('title');
   let valid=await p.evaluate(()=>Array.from(document.querySelectorAll('#panel button:not([hidden]),#info')).every(el=>{const r=el.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.top>=0}));
   assert(valid,'panel '+w);
   if(w<h){
    const gap=await p.evaluate(()=>document.querySelector('#info').getBoundingClientRect().top-document.querySelector('#detail').getBoundingClientRect().bottom);
    assert(gap>0,'portrait menu clearance '+w+' '+gap);
   }
   await tap('vision');
   assert(await visible('cameraSheet'));
   const box=await p.locator('#cameraSheet section').boundingBox();
   assert(box.x>0&&box.x+box.width<w+1&&box.y>0&&box.y+box.height<h+1,JSON.stringify({w,h,box}));
   if([786,393,320].includes(w))await p.screenshot({path:'.build/optin-'+w+'.png'});
   await p.evaluate(()=>document.querySelector('#camExpress').click());
   assert.deepEqual(await choices(),[],'programmatic clicks cannot opt in');
   await tap('camCancel');
  }
  await p.setViewportSize({width:786,height:393});await send('idle');
  await show();await tap('camExpress');assert.deepEqual(await choices(),[2]);
  assert(await visible('watching'));
  await face(.12,.18,-.30);await p.clock.runFor(590);
  let s=await pose();
  assert(s.follow&&s.lookX<-.80&&s.lookY<-.70&&s.tilt<-.12&&s.wave>.8&&!s.smiling,JSON.stringify(s));
  await p.screenshot({path:'.build/vision-look.png'});
  await face(.86,.77,.30,.88);await p.clock.runFor(300);
  s=await pose();assert(s.lookX>.55&&!s.smiling);
  await face(.86,.77,.30,.93);await p.clock.runFor(420);
  s=await pose();assert(s.smiling&&s.delight>.55&&s.tilt>.10,JSON.stringify(s));
  await p.screenshot({path:'.build/vision-smile.png'});
  await face(.7,.5,0,.05,-1);await p.clock.runFor(250);
  s=await pose();assert.equal(s.wink,-1);
  await p.screenshot({path:'.build/vision-wink.png'});
  await face(null);await p.clock.runFor(1300);assert(!(await pose()).follow);
  await p.evaluate(()=>{window.live=setInterval(()=>window.pixelStatus({state:'idle'}),1000)});
  await p.clock.runFor(25500);assert((await pose()).nap>.8);
  await face(.5,.5,0,0);await p.clock.runFor(480);
  s=await pose();assert(s.follow&&s.wave>.75&&s.nap===0);
  await p.evaluate(()=>clearInterval(window.live));await send('approval');
  assert(!(await visible('watching')));assert.deepEqual(await choices(),[2,0]);
  await face(.98,.01,.4,.9,-1);await p.clock.runFor(480);s=await pose();
  assert(!s.follow&&s.asking&&!s.smiling&&s.wink===0&&s.tilt===0);
  await tap('title');assert(await p.locator('#vision').isDisabled());await tap('close');
  await send('running');await show();await tap('camFollow');await face(.16,.4,0);await p.clock.runFor(440);
  assert((await pose()).lookX<-.7&&(await pose()).wave>.7);await p.screenshot({path:'.build/vision-wave.png'});await tap('watching');assert.deepEqual(await choices(),[2,0,1,0]);
  await show();await tap('camExpress');
  await tap('title');await tap('demo');assert(!(await visible('watching')));
  await send('approval');await send('idle');await show();await tap('camFollow');
  await p.clock.runFor(6380);assert(!await visible('watching'));assert.equal(await p.locator('#title').textContent(),'等待连接');
  await send('running');await show();await tap('camFollow');await tap('title');await tap('mode');
  assert(!await visible('watching'));assert(!await visible('pet'));
  await tap('title');assert(!await visible('vision'));await tap('mode');
  await p.evaluate(()=>window.pixelVision(0,'permission'));assert(await visible('cameraNote'));
  assert.deepEqual(errs,[]);assert.deepEqual(remote,[]);
  console.log('Camera opt-in, six sizes, local-only controls, pose, smile hysteresis, wink, sleep, return and stop priority passed.');
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
