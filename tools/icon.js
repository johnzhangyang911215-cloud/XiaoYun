// Export both launcher icons from the idle pose of the bundled 3D character.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('url'), path=require('path'),fs=require('fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try {
  const p=await b.newPage({viewport:{width:1024,height:1024},reducedMotion:'reduce'});
  await p.addInitScript(()=>{window.PixelLight={dim:()=>{}}});
  await p.goto(pathToFileURL(path.resolve('web/index.html')).href);
  await p.waitForSelector('body.pet');
  await p.evaluate(()=>window.pixelStatus({state:'idle',seconds:0,count:0}));
  await p.addStyleTag({content:'html,body,#screen{background:transparent}#display{top:92px;bottom:92px;left:92px;right:92px;border-radius:190px;background:linear-gradient(#222431,#070713);overflow:hidden;box-shadow:0 16px 32px #0004,inset 0 4px 9px #ffffff30}#stage{width:866px!important;height:866px!important;margin:10px 0 0!important}#caption,#tip,#badge{display:none}'});
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await p.screenshot({path:'mac/AppIcon.png',omitBackground:true});
  await p.setViewportSize({width:432,height:432});
  await p.addStyleTag({content:'#display{inset:0;box-shadow:none;background:transparent;border-radius:0}#stage{width:309px!important;height:309px!important}#halo{display:none}'});
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  fs.mkdirSync('android/res/drawable-nodpi',{recursive:true});
  await p.screenshot({path:'android/res/drawable-nodpi/peticon.png',omitBackground:true});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
