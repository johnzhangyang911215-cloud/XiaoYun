'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('url'),path=require('path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const page=await b.newPage({viewport:{width:900,height:450}});
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))external.push(r.url().slice(0,60))});
  await page.goto(pathToFileURL(path.resolve('dist/小云试玩.html')).href);
  await page.waitForSelector('body.pet');
  await page.locator('#trialControls button').nth(3).click();
  await page.waitForTimeout(2700);
  assert.equal(await page.locator('#title').innerText(),'待审批');
  const sizes=[[1340,780],[920,460],[786,393],[680,390],[640,320],[520,300],[390,790],[320,640],[800,800],[768,900]];
  for(let [width,height] of sizes){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
   for(const [key,label] of [['1','Codex'],['2','进行中'],['3','待审批'],['4','已完成'],['5','远程加班中']]){
    await page.keyboard.press(key);
    assert.equal(await page.locator('#title').innerText(),label);
    const rect=await page.locator('#trialControls').boundingBox();
    const badge=await page.locator('#badge').boundingBox();
    assert(rect.x>=0&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,JSON.stringify({width,height,rect}));
    assert(badge&&badge.x>=0&&badge.y>=0);
    if(key==='5'){
     const chip=await page.locator('#taskLight').boundingBox();
     const bell=await page.locator('#knock').boundingBox();
     assert(chip&&bell&&chip.y+chip.height<=bell.y&&bell.y+bell.height<=rect.y,JSON.stringify({width,height,rect,chip,bell}));
     await page.locator('#badge').click();
     await page.locator('#story-letter').click();
     const mail=await page.locator('#mail').boundingBox();
     assert(mail&&mail.y+mail.height<=rect.y,JSON.stringify({width,height,rect,mail}));
     await page.locator('#mail').click();
     assert.match(await page.locator('#mail').innerText(),/已签收/);
    }
    if(width===920&&key==='2'||width===390&&key==='4')await page.screenshot({path:'.build/demo-'+width+'.png'});
   }
  }
  await page.keyboard.press('5');
  await page.locator('#title').click();assert(await page.locator('#panel').isVisible());
  assert(!await page.locator('#trialControls').isVisible());
  await page.locator('#close').click();await page.keyboard.press('0');
  assert.equal(await page.locator('#title').innerText(),'Codex');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(sizes.length*6+' offline layouts passed. Doorbell, mail, selector, keyboard, panel and local-only assets passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
