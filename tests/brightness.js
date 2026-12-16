'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const {pathToFileURL}=require('url'),path=require('path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:786,height:393},isMobile:true,hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   window.changes=[];
   window.PixelLight={dim(dark){window.changes.push(dark)},knock(){},vision(){},petMode:()=>true};
  });
  await p.goto(pathToFileURL(path.resolve('web/index.html')).href);
  await p.waitForSelector('body.pet');
  const brightness=(dim,manual,time)=>p.evaluate(v=>window.pixelBrightness(...v),[dim,manual,time]);
  const status=board=>p.evaluate(board=>window.pixelStatus({state:'running',board,link:'Wi-Fi',battery:'100,294,1'},0,0),board);
  const tap=id=>p.locator('#'+id).tap();
  const text=id=>p.locator('#'+id).innerText();
  const night=()=>p.locator('#screen').evaluate(t=>t.classList.contains('dim'));
  const sizes=[[786,393],[393,786],[320,640],[640,320],[915,412],[360,740],[520,300]];
  let layouts=0;
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height});
   for(const board of ['','overtime']){
    await status(board);await tap('title');
    for(const dark of [false,true]){
     await brightness(dark,false,dark?'09:00':'18:30');
     assert.equal(await night(),dark);
     assert.equal(await text('nextLight'),dark?'09:00 调亮':'18:30 调暗');
     assert.equal(await text('dim'),dark?'调亮':'调暗');
     const invalid=await p.evaluate(()=>Array.from(document.querySelectorAll('#panel button:not([hidden]),#info,#nextLight')).filter(el=>{
      const r=el.getBoundingClientRect();
      return r.left<-.5||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5||el.scrollWidth>el.clientWidth+1;
     }).map(e=>[e.id, e.getBoundingClientRect().toJSON()]));
     assert.deepEqual(invalid,[],JSON.stringify({width,height,board,dark,invalid}));
     if(width===786&&!board)await p.screenshot({path:'.build/brightness-'+(dark?'night':'day')+'.png',animations:'disabled'});
     layouts++;
    }
    await tap('close');
   }
  }
  await status('');await tap('title');await tap('dim');
  await brightness(false,true,'09:00');await tap('title');
  assert.equal(await text('nextLight'),'临时调亮');assert(!await night());
  await brightness(false,false,'18:30');assert.equal(await text('nextLight'),'18:30 调暗');
  await tap('dim');await brightness(true,true,'18:30');await tap('title');
  assert.equal(await text('nextLight'),'临时调暗');assert(await night());
  await brightness(true,false,'09:00');assert.equal(await text('nextLight'),'09:00 调亮');
  await brightness(false,false,'18:30');assert(!await night());
  assert.deepEqual(await p.evaluate(()=>window.changes),[false,true]);
  assert.deepEqual(errors,[]);
  console.log(layouts+' brightness menu layouts passed, including foreground updates, manual selections and return to automatic.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
