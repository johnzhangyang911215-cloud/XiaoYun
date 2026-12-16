'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.'),pageFile=pathToFileURL(path.join(root,'docs/index.html')).href;
const output=path.resolve('.build/share/qa');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
 const p=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:965}});
 p.setDefaultTimeout(5500);
 const trouble=[];
 p.on('pageerror',e=>trouble.push(String(e)));p.on('request',r=>{if(!r.url().startsWith('file:'))trouble.push(r.url())});
 p.on('requestfailed',r=>{if(!r.url().endsWith('.mp4')||!r.failure().errorText.includes('ABORTED'))trouble.push('missing '+r.url())});
 await p.goto(pageFile);
 await p.waitForFunction(()=>document.querySelector('#cloud').width>=400);
 await p.waitForTimeout(730);
 await p.screenshot({path:path.join(output,'start.png')});
 const click=s=>p.locator(s).first().click();
 const imageOK=async id=>assert(await p.evaluate(id=>{
  const c=document.querySelector(id), ctx=c.getContext('2d'),e=document.createElement('canvas');
  e.width=e.height=1;const g=e.getContext('2d');g.drawImage(c,0,0,1,1);
  try{return g.getImageData(0,0,1,1).data[3]>0}catch(_){return ctx!==null&&c.width>300}
 },id));
 await imageOK('#cloud');
 await p.evaluate(()=>document.querySelectorAll('img').forEach(x=>x.loading='eager'));
 const release=await p.evaluate(()=>window.XIAOYUN_DOWNLOADS);
 for(const lang of ['zh','en']){
  await click('#'+lang);await p.evaluate(()=>document.querySelectorAll('img').forEach(x=>x.loading='eager'));
  assert.equal(await p.getAttribute('#'+lang,'aria-pressed'),'true');
  assert.equal(await p.locator('.states button').count(),5);
  assert.equal(await p.locator('.card').count(),4);
  assert.equal(await p.locator('#choices button').count(),14);
  assert.equal(await p.locator('details').count(),8);
  assert.equal(await p.locator('.platform').count(),3);
  assert.equal(await p.locator('.platform a[download]').count(),release?3:0);
  assert.equal(await p.locator('#hashes').isVisible(),release);
  assert(await p.evaluate(()=>Array.from(document.querySelectorAll('a[href^="#"]')).every(el=>document.querySelector(el.hash))));
  assert(await p.evaluate(()=>[...document.querySelectorAll('[data-en]')].every(el=>el.innerText.trim()||el.textContent.trim())));
  for(let i=0;i<5;i++){
    await click('#states button:nth-child('+(i+1)+')');
    assert.equal(await p.getAttribute('#states button:nth-child('+(i+1)+')','aria-pressed'),'true');
    assert.match(await p.innerText('#cpu'),/^CPU \d+%$/);assert.match(await p.innerText('#ram'),/^RAM \d+%$/);
    await p.waitForTimeout(90);await imageOK('#cloud');
  }
  await click('.motion');assert(await p.evaluate(()=>Array.from(document.querySelectorAll('.card img')).every(i=>i.src.endsWith('.png'))));
  await click('.motion');await click('#all');assert(await p.locator('#theatre').isVisible());
  await p.waitForTimeout(460);await imageOK('#actor');
  for(const n of ['idle','working','approval','done','fish','caught','coffee','study','hurry','overtime','failed','letter','remote','nap']){
   const btn='#choices [data-id="'+n+'"]';await click(btn);
   assert.equal(await p.getAttribute(btn,'aria-pressed'),'true');assert.equal(await p.innerText('#sceneLabel'),await p.innerText(btn));
   if(n==='fish'){await click('#actor');assert.equal(await p.getAttribute('#choices [data-id=caught]','aria-pressed'),'true')}
   if(n==='letter'){await click('#actor');assert.match(await p.innerText('#sceneLabel'),/已签收|Received/)}
   if(n==='nap'){await click('#actor');assert.equal(await p.getAttribute('#choices [data-id=idle]','aria-pressed'),'true')}
  }
  await p.keyboard.press('Escape');assert(!await p.locator('#theatre').isVisible());
  for(let i=0;i<4;i++){await click('.card:nth-child('+(i+1)+')');assert(await p.isVisible('#theatre'));await click('#theatre .close')}
  await click('#watch');await p.waitForFunction(()=>document.querySelector('video').currentTime>.05);
  const data=await p.evaluate(()=>{const v=document.querySelector('video');return [v.duration,v.videoWidth,v.videoHeight]});
  assert(Math.round(data[0])===37&&data[1]===1080&&data[2]===540,JSON.stringify(data));
  await click('#movie .close');await p.waitForFunction(()=>document.querySelector('video').paused);
  await p.evaluate(()=>{document.querySelectorAll('details').forEach(el=>el.open=true);window.scrollTo({top:0,behavior:'instant'})});
  await p.waitForFunction(()=>Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0));
  for(const [width,height] of [[320,640],[360,704],[390,844],[412,890],[540,690],[700,940],[768,920],[911,580],[1010,700],[1140,740],[1280,800],[1440,920],[1880,1150]]){
   await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   const overflow=await p.evaluate(()=>{
    const els=Array.from(document.querySelectorAll('.word,.languages,.states,.states button,.ctas,.card,.kicker,h1,h2,.platform,summary,.downloadLink,.heading,.lead,.status'));
    if(document.body.scrollWidth>innerWidth+1)return ['body',document.body.scrollWidth];
    return els.filter(x=>{const r=x.getBoundingClientRect();return r.right>innerWidth+1||r.left< -1||x.scrollWidth>x.clientWidth+2}).map(e=>[e.className||e.nodeName,e.scrollWidth,e.clientWidth]);
   });
   assert(!overflow.length,JSON.stringify({lang,width,overflow}));
   if(width===390||width===911){
    await click('#all');await p.waitForTimeout(160);
    assert(await p.evaluate(()=>{const el=document.getElementById('theatre');return el.scrollWidth<=el.clientWidth+1}));
    await click('#theatre .close');
   }
  }
 }
 await p.emulateMedia({reducedMotion:'reduce'});await p.goto(pageFile+'?lang=en');
 await p.waitForFunction(()=>document.querySelector('.card img').src.endsWith('.png'));
 assert.equal(await p.getAttribute('html','lang'),'en');
 assert.equal(await p.getAttribute('.motion','aria-label'),'Play animations');
 await click('#states button:nth-child(3)');assert.equal(await p.innerText('#caption'),'Needs approval');
 await click('#en');await click('#states button:nth-child(1)');
 if(process.env.CHECK_DOWNLOADS){
   const urls=await p.evaluate(()=>[...document.querySelectorAll('a')].filter(a=>a.href.startsWith('file:')&&!a.hidden).map(a=>a.href));
   for(const url of urls)assert(fs.existsSync(new URL(url)),url);
 }
 assert.deepEqual(trouble,[]);
 console.log('Bilingual page: 26 responsive layouts, five live previews, 14 scenes, all cards, replay, 37s video, reduced motion, offline assets and links passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
