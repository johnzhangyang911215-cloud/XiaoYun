'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const {pathToFileURL}=require('url'),path=require('path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const p=await browser.newPage({viewport:{width:393,height:786},isMobile:true,hasTouch:true});
  const errors=[],external=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('request',r=>{if(!r.url().startsWith('file:'))external.push(r.url())});
  await p.clock.install();
  await p.addInitScript(()=>{
   window.choices=[];window.nap=false;
   window.PixelLight={dim(){},vision(mode){window.choices.push(mode);window.pixelVision(mode,'')},
    petMode:()=>true,setPetMode(){},sleepy(n){window.nap=n},knock(){}};
  });
  await p.goto(pathToFileURL(path.resolve('web/index.html')).href);
  await p.waitForSelector('body.pet');
  await p.evaluate(()=>{
   const draw=window.Companion.prototype.draw;
   window.Companion.prototype.draw=function(s){window.pose=s;return draw.call(this,s)};
  });
  const send=(state,board,door=0)=>p.evaluate(([m,d])=>window.pixelStatus(m,0,d),[{state,board,count:7,seconds:8652,link:'USB',battery:'82,310,1'},door]);
  const tap=id=>p.locator('#'+id).tap(), visible=id=>p.locator('#'+id).isVisible();
  const text=id=>p.locator('#'+id).innerText();
  const advance=ms=>p.clock.runFor(ms);
  const pose=()=>p.evaluate(()=>window.pose), choices=()=>p.evaluate(()=>window.choices);
  const remote=()=>p.evaluate(()=>document.body.classList.contains('remote'));
  assert.equal(await send('running'),'');
  await tap('title');await tap('vision');await tap('camFollow');
  assert.deepEqual(await choices(),[1]);assert(await visible('watching'));
  assert.equal(await send('running','overtime'),'overtime');await advance(320);
  assert.deepEqual(await choices(),[1,0]);assert(!(await visible('watching')));
  assert((await pose()).remote&&!(await pose()).follow);
  assert.equal(await send('idle','office'),'office');await advance(400);
  await p.evaluate(()=>{window.pixelFace(.4,.6,0,1,1);window.petCloud()});
  await advance(550);
  assert(!(await pose()).follow);assert((await pose()).age>10);
  assert(!(await visible('cameraSheet')));
  await tap('title');
  for(const id of ['vision','demo'])assert(!await visible(id));
  await tap('close');await send('idle');
  assert(!(await remote()));assert.deepEqual(await choices(),[1,0]);
  await tap('title');await tap('vision');assert(await visible('cameraSheet'));
  await send('done','office');assert(!await visible('cameraSheet'));
  await send('idle');await tap('title');await tap('demo');assert(await visible('badge'));
  await send('running','overtime');assert(!await visible('badge'));
  await advance(1500);
  const first=await pose();assert(first.remote&&first.working);
  await send('running','overtime');await advance(800);
  assert((await pose()).elapsed>first.elapsed,'heartbeat must not restart the animation');
  await advance(5800); // Heartbeat expiry is polled every 250 ms.
  assert.equal(await text('title'),'等待连接');assert(!await remote());assert(!await visible('taskLight'));
  for(const bad of ['<script>','constructor','__proto__',true,{},['office'],null]){
   assert.equal(await send('running',bad),'');assert(!await remote());assert.equal(await text('title'),'进行中');
  }
  let count=0;
  for(const style of ['pet','classic']){
   assert.equal(await visible('pet'),style==='pet');
   for(const [width,height] of [[393,786],[786,393],[320,640],[640,320],[1080,2160],[2160,1080],[800,600],[412,915]]){
    await p.setViewportSize({width,height});
    await p.evaluate(()=>window.dispatchEvent(new Event('resize')));
    for(const [board,title] of [['overtime','远程加班中'],['office','远程办公中']]){
     for(const [state,label] of Object.entries({idle:'待机',running:'进行中',approval:'待审批',done:'已完成',unknown:'状态不可用',failed:'任务出错',interrupted:'已中断'})){
      const door=state==='idle'?2:state==='approval'?3:state==='done'?6:0;
      assert.equal(await send(state,board,door),board);
      const res=await p.evaluate(()=>{
       // Check the character bounds directly. The soft halo extends past the stage.
       const art=document.body.classList.contains('pet')?'pet':'blob';
       const rects=[art,'title','detail','taskLight','knock'].map(id=>{
        const e=document.getElementById(id),r=e.getBoundingClientRect();
        return {id,x:r.left,y:r.top,w:r.width,h:r.height,b:r.bottom,right:r.right,sw:e.scrollWidth,cw:e.clientWidth}
       });
       const [stage,title,hint,light,bell]=rects;
       return {valid:rects.every(r=>r.w>0&&r.h>0&&r.x>=-1&&r.y>=-1&&r.b<=innerHeight+1&&r.right<=innerWidth+1&&r.sw<=r.cw+2)
          &&(stage.b<=title.y+1||stage.right<=title.x+1)&&title.b<=hint.y&&hint.b<=light.y&&light.b<=bell.y,rects,
          title:document.getElementById('title').innerText,hint:document.getElementById('detail').innerText,
          light:document.querySelector('#taskLight b').innerText,state:document.body.dataset.state};
      });
      assert(res.valid,JSON.stringify({style,width,height,board,state,res}));
      assert.equal(res.title,title);assert.equal(res.hint,'请勿使用键鼠或关机');
      assert.equal(res.light,label);assert.equal(res.state,state);
      count++;
     }
    }
   }
   // The classic display drifts continuously. Tap its actual on-screen centre.
   const box=await p.locator('#title').boundingBox();
   await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
   await tap('mode');
  }
  await send('approval');assert.equal(await text('title'),'待审批');assert(!(await visible('taskLight')));
  await send('running');assert.match(await text('detail'),/7 个任务/);
  assert.deepEqual(await choices(),[1,0]);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(count+' remote layouts, camera closure, task priority, reconnect, timeouts and malformed sign checks passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
