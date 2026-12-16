'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {pathToFileURL}=require('url'),path=require('path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:393,height:786},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(4000);
  const errors=[],bad=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('request',r=>{if(!r.url().startsWith("file:"))bad.push(r.url())});
  await p.clock.install();
  await p.addInitScript(()=>{
   window.calls=[];
   window.PixelLight={dim(){},vision(n){window.calls.push('vision'+n);window.pixelVision(n,'')},
    knock(){window.calls.push('knock')},claimMail(n){window.calls.push('claim'+n)}};
  });
  await p.goto(pathToFileURL(path.resolve('web/index.html')).href);await p.waitForSelector('body.pet');
  await p.evaluate(()=>{
   const draw=window.Companion.prototype.draw;
   window.Companion.prototype.draw=function(s){
    window.pose={...s,glasses:!!s.glasses};
    return draw.call(this,s);
   };
  });
  const advance=ms=>p.clock.runFor(ms);
  const tap=id=>p.locator('#'+id).tap();
  const show=async()=>{await tap('title');await tap('demo');await tap('badge')};
  const visible=id=>p.locator('#'+id).isVisible();
  const label=id=>p.locator('#'+id).textContent();
  const pose=()=>p.evaluate(()=>window.pose),calls=()=>p.evaluate(()=>window.calls);
  const send=(state,seconds=0,mail=0,board='',door=-1)=>p.evaluate(args=>window.pixelStatus(...args),[{state,seconds,count:1,board,link:'USB'},mail,door]);
  const face=()=>p.evaluate(()=>window.pixelFace(.48,.55,0,.1,0));
  const keep=state=>p.evaluate(state=>{window.beat=setInterval(()=>window.pixelStatus({state,seconds:225}),1000)},state);
  const stop=()=>p.evaluate(()=>clearInterval(window.beat));
  for(const [sec,expected] of [[2,0],[299,0],[300,1],[899,1],[900,2],[1799,2],[1800,3],[3599,3],[3600,4],[7600,4],[20,0]]){
   await send('running',sec);await advance(240);
   const s=await pose();
   assert.equal(s.level,expected);assert.equal(s.glasses,expected>=2);
  }
  await send('running',299);await advance(1150);assert.equal((await pose()).level,1);
  await send('failed');await advance(330);assert((await pose()).failed);
  await send('interrupted');await advance(330);assert(!(await pose()).failed);
  await send('idle');await keep('idle');await advance(31500);assert(!(await pose()).fish);
  await tap('title');await tap('vision');await tap('camFollow');
  await advance(31600);assert(!(await pose()).fish,'seeing nobody at startup cannot trigger fishing');
  await face();await advance(510);assert((await pose()).follow);
  await p.evaluate(()=>window.pixelFace(null));await advance(28950);
  assert(!(await pose()).fish,'30 second threshold');await advance(1100);assert((await pose()).fish);
  await face();await advance(1000);
  let s=await pose();assert(!s.fish&&s.caught&&s.working&&!s.nap);
  await tap('pet');await advance(270);assert((await pose()).shy);
  await advance(5350);assert(!(await pose()).caught);
  await stop();await send('running');await keep('running');await face();await advance(30900);
  assert((await pose()).fish);await stop();await send('approval');await advance(300);
  assert((await pose()).asking&&!(await pose()).fish);
  assert.deepEqual(await calls(),['vision1','vision0']);
  await send('idle',0,3);await advance(420);assert((await pose()).mail===3 && await visible('mail'));
  await tap('title');await tap('vision');await tap('camExpress');await face();await advance(540);
  assert.match(await label('detail'),/回来/);
  await tap('watching');
  const canvas=await p.locator('#pet').boundingBox();
  await p.touchscreen.tap(canvas.x+canvas.width*.5,canvas.y+canvas.height*.75);
  assert.equal((await calls()).at(-1),'claim3');
  await send('idle');await p.evaluate(()=>window.pixelSigned(3));await advance(330);
  assert.match(await label('mail'),/已签收/);
  await advance(3800);assert(!await visible('mail'));
  for (const state of ['approval','running','interrupted','failed','unknown','offline']){
   await send(state,200,4);assert(!await visible('mail'));
  }
  await send('done',8,2);await advance(2200);assert(await visible('mail'));assert.equal((await pose()).mail,2);
  await tap('mail');assert.equal((await calls()).at(-1),'claim2');
  await send('running',500,4,'office',0);
  assert(await visible('knock')&&!await visible('mail'));
  await p.evaluate(()=>document.getElementById('knock').click());
  assert(!(await calls()).includes('knock'));
  await tap('knock');assert.equal((await calls()).at(-1),'knock');
  for(const stage of [1,2,3,4,5]){
   await send('approval',0,7,'overtime',stage);await advance(240);
   assert(await p.locator('#knock').isDisabled());assert.equal(await label('taskLight'),'Codex待审批');
   assert.equal((await pose()).reply,['','','','收到，马上联系你','请稍等 5 分钟','请钉钉联系我'][stage]);
  }
  await send('idle',0,3,'office',6);assert(!(await p.locator('#knock').isDisabled()));
  await send('idle',0,3,'office');assert(!await visible('knock'),'old Mac has no doorbell');
  await send('idle',0,3);assert(await visible('mail')&&!await visible('knock'));
  const before=await calls();
  await show();assert(await visible('storySheet'));assert.equal(await p.locator('#storyGrid button').count(),10);
  await tap('story-letter');await tap('mail');assert.match(await label('mail'),/已签收/);
  await tap('badge');await tap('story-desk');await tap('knock');await advance(2400);
  assert.equal((await pose()).reply,'请稍等 5 分钟');
  await send('approval');assert(!await visible('badge')&&!await visible('knock'));assert.equal(await label('title'),'待审批');
  await send('running');await show();await send('running',0,0,'office',0);
  assert(!await visible('storySheet')&&!await visible('badge')&&await visible('knock'));
  assert.deepEqual(await calls(),before,'rehearsals never perform real actions');
  await advance(6600);assert(!await visible('knock'));assert.equal(await label('title'),'等待连接');
  await send('idle');await show();await tap('story-hurry');await keep('idle');await advance(35600);
  assert(!await visible('badge'));await stop();
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  console.log('Theatre, 30-second presence, real/demonstration separation, returns, handoff, approvals, timeouts and all reply states passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
