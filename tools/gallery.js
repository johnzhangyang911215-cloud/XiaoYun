const {chromium}=require('playwright-core');
const {pathToFileURL}=require('url'),path=require('path');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try {
  const p=await b.newPage({viewport:{width:1200,height:900}});
  await p.goto(pathToFileURL(path.resolve('说明.html')).href);
  assert(await p.evaluate(()=>document.images.length===27 && Array.from(document.images).every(i=>i.complete&&[540,656,786,1080,1520,760].includes(i.naturalWidth)&&i.naturalHeight>0)));
  assert.equal(await p.locator('#workScenes figure').count(),8);
  assert.equal(await p.locator('#bellSteps figure').count(),2);
  assert(await p.evaluate(()=>Array.from(document.querySelectorAll('a[href^="#"]')).every(a=>document.querySelector(a.hash))));
  await p.screenshot({path:'.build/help-wide.png'});
  await p.setViewportSize({width:368,height:770});
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await p.screenshot({path:'.build/help-small.png'});
  await p.setViewportSize({width:1320,height:685});
  await p.addStyleTag({content:'body{width:100%;padding:0;margin:0;background:#141419}.gallery{margin:0;padding:16px;gap:12px}figure{background:#000;overflow:hidden;border-radius:18px}figure img{border:0;border-radius:0;margin:0}figcaption,header,p,section,footer{display:none}'});
  await p.locator('.gallery').first().screenshot({path:'preview/小云四种状态.png'});
  await p.addStyleTag({content:'section#camera{display:block;border:0;margin:0;padding:0}section#camera>*:not(#gestures){display:none}body>.gallery{display:none}#gestures{display:grid}'});
  await p.locator('#gestures').screenshot({path:'preview/对视动作模拟.png'});
  await p.evaluate(()=>{
    const grid=document.createElement('div');
    grid.id='moments';grid.className='gallery';
    for(const name of ['fish','pile','reply','mail']){
      const image=document.querySelector('img[src="screens/story-'+name+'.webp"]');
      const tile=image.closest('figure').cloneNode(true);
      tile.removeAttribute('style');
      grid.append(tile);
    }
    document.body.prepend(grid);
  });
  await p.addStyleTag({content:'#moments{display:grid;grid-template-columns:1fr 1fr;padding:12px;gap:10px}'});
  assert(await p.locator('#moments figure').evaluateAll(tiles=>tiles.every(t=>Math.abs(t.clientWidth-2*t.clientHeight)<=1)));
  await p.locator('#moments').screenshot({path:'preview/小云剧场四幕.png'});
  console.log('Help and device gallery OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
